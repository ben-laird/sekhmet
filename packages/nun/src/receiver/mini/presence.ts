/**
 * Who's listening to a receiver: `observers`, the count now; `presence`, a
 * stream of its changes; and `closeWhenUnobserved`, opt-in refcounting
 * built on it.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import type { Ending } from "@/src/ending/mini/core.ts";
import { CENSUS } from "@/src/kernel/nun.ts";
import { count } from "@/src/presence/mini/accessors.ts";
import type { Presence } from "@/src/presence/mini/core.ts";
import { isJoined } from "@/src/presence/mini/predicates.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { isNext } from "@/src/signal/mini/predicates.ts";
import { unwrap } from "@/src/signal/mini/unwrap.ts";
import { MINI_PRESENCE, presenceOf } from "./census.ts";
import { close, lifetime, type Receiver, subscribe } from "./core.ts";
import { type OperatorSink, operator } from "./operator.ts";

/**
 * How many observers are attached to the receiver's node now: its
 * subscriptions, and the operators reading it. An operator stays attached
 * until its output ends or closes.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver
 * @returns The count
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, map, observers, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * subscribe(receiver, () => {});
 * map(receiver, (n) => n * 2);
 * assertEquals(observers(receiver), 2);
 * ```
 */
export function observers<T, R>(self: Receiver<T, R>): number {
	return getStructParams(self)[CENSUS].observers();
}

/**
 * Who's listening, as a stream: a new receiver of the node's
 * {@linkcode Presence}, `Joined({ count })` as an observer attaches and
 * `Left({ count })` as one detaches, with the count each leaves. Only who
 * calls it pays: a node nobody asked keeps only its count, and the data
 * stream is untouched.
 *
 * - **The current count first.** Each subscriber first hears where the
 *   count stands, as the event that would have left it there:
 *   `Left({ count: 0 })` for nobody, otherwise `Joined({ count })`.
 * - **Trampolined.** A change made while the node is delivering waits in
 *   the node's mailbox behind all mail queued before it, so it is never
 *   heard in the middle of a delivery.
 * - **Its count can be stale.** Each event carries the count it left when
 *   it happened. Observers that join or leave before it is heard change
 *   `observers(self)` but not the event, so during a delivery the two can
 *   differ: code that acts on a count (closing, pausing) checks
 *   `observers(self)` when it hears the event, as `closeWhenUnobserved`
 *   does.
 * - **Its end.** When the node's stream ends, its subscriptions end and its
 *   operators stop, so the presence stream hears `Left` down to
 *   `Left({ count: 0 })`, then ends with `Ended(Ok(Done()))`. On a node
 *   that already ended, it has ended too.
 * - **Its own lifetime.** Each call returns a new receiver; closing it
 *   stops only that one hearing the count. It has a `presence` of its own.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver
 * @returns A receiver of who's listening to it
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, presence, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { count } from "@sekhmet/nun/presence/mini";
 * import { isNext, unwrap } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const counts: number[] = [];
 * subscribe(presence(receiver), (signal) => {
 * 	if (isNext(signal)) counts.push(count(unwrap(signal)));
 * });
 *
 * const subscription = subscribe(receiver, () => {});
 * subscription.close();
 * assertEquals(counts, [0, 1, 0]);
 * ```
 */
export function presence<T, R>(
	self: Receiver<T, R>,
): Receiver<Presence, Ending> {
	const params = getStructParams(self);
	return presenceOf({
		census: params[CENSUS],
		panics: params.panics,
		forms: MINI_PRESENCE,
	});
}

/**
 * A view of the receiver that closes itself once nobody is listening: when
 * its count drops to 0 after having been above 0, as its last subscription
 * or operator leaves. A subscriber that leaves and another that joins in
 * the same delivery keep it open: it closes only when its `observers` is 0
 * as it hears the `Left({ count: 0 })`. Opt-in refcounting, built on its
 * `presence`: closing
 * it delivers its close, `Closed({ by: "receiver" })` (or what the source's
 * close carries into), and stops it hearing `self`, so `self`'s count drops
 * too, and the signal travels up a chain one view at a time. A view nobody
 * has joined yet stays open. `self` itself is untouched.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver
 * @returns A view that closes when its last observer leaves
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import {
 * 	channel,
 * 	closeWhenUnobserved,
 * 	lifetime,
 * 	observers,
 * 	subscribe,
 * } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const shared = closeWhenUnobserved(receiver);
 * const subscription = subscribe(shared, () => {});
 * assertEquals(observers(receiver), 1);
 *
 * subscription.close();
 * assertEquals(unionKinds(lifetime(shared).phase()), "Ended");
 * assertEquals(observers(receiver), 0);
 * ```
 */
export function closeWhenUnobserved<T, R>(
	self: Receiver<T, R>,
): Receiver<T, R> {
	const view = operator({
		source: self,
		start: (sink: OperatorSink<T, R>) => {
			return {
				observer: (signal: Signal<T, R>) => {
					match(signal)({ Next: sink.send, Ended: sink.end });
				},
			};
		},
	});
	let observed = false;
	const listening = presence(view);
	subscribe(listening, (signal) => {
		if (!isNext(signal)) return;
		const event = unwrap(signal);
		if (isJoined(event)) {
			observed = true;
		} else if (observed && count(event) === 0 && observers(view) === 0) {
			// The event's count is from when it was queued; a join since then
			// makes it stale, and the next leave to 0 closes the view instead
			close(view);
		}
	});
	lifetime(view).defer(() => {
		close(listening);
	});
	return view;
}

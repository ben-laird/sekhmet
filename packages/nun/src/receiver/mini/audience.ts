/**
 * Who's listening to a view: `audience`, its count now and a stream of
 * its changes; and `closeWhenUnobserved`, opt-in refcounting built on it.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import {
	foreignView,
	tryReceiver,
	trySender,
	trySink,
} from "@/src/kernel/seal.ts";
import { count } from "@/src/presence/mini/accessors.ts";
import { isJoined } from "@/src/presence/mini/predicates.ts";
import { type Audience, Sender } from "@/src/sender/mini/sender.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { isNext } from "@/src/signal/mini/predicates.ts";
import { unwrap } from "@/src/signal/mini/unwrap.ts";
import { close, lifetime, Receiver, subscribe } from "./core.ts";
import { type OperatorSink, operator } from "./operator.ts";

/**
 * Who's listening to a view's node: its {@linkcode Audience}, the count
 * now (`observers()`) and a new presence stream of its changes
 * (`presence()`). It reads the view, never acts on it, and each view
 * builds its audience once, so every call hands out the same one.
 *
 * - **A receiver's** counts its node: its subscriptions, and the operators
 *   reading it. An operator stays attached until its output ends or
 *   closes.
 * - **A sender's** is the audience it was built with: a channel's sender
 *   counts its receiver's node, and a self-built one forwards what it
 *   delivers into.
 * - **An operator's sink's** counts the operator's output, so an operator
 *   that holds a timer or a buffer can pause on `Left({ count: 0 })`.
 *
 * A receiver's and an operator sink's audience is mini, on a main view
 * too: its presence stream is a mini receiver of mini `Presence`s. A
 * sender's is the one it was built with, main for a main sender. A main
 * view's `meta.audience()` hands out main values.
 *
 * @param view The receiver, sender or operator's sink
 * @returns Who's listening to it
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { audience, channel, map, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { count } from "@sekhmet/nun/presence/mini";
 * import { isNext, unwrap } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const counts: number[] = [];
 * subscribe(audience(sender).presence(), (signal) => {
 * 	if (isNext(signal)) counts.push(count(unwrap(signal)));
 * });
 *
 * subscribe(receiver, () => {});
 * map(receiver, (n) => n * 2);
 * assertEquals(audience(receiver).observers(), 2);
 * assertEquals(counts, [0, 1, 2]);
 * ```
 */
export function audience(
	view: Receiver<unknown, unknown> | Sender<never> | OperatorSink<never, never>,
): Audience {
	const kernel = kernelOf(view);
	if (kernel === undefined) {
		return foreignView({
			accepts: ["Receiver", "Sender", "OperatorSink"],
			given: view,
		});
	}
	return kernel.audience;
}

/**
 * A view of the receiver that closes itself once nobody is listening: when
 * its count drops to 0 after having been above 0, as its last subscription
 * or operator leaves. A subscriber that leaves and another that joins in
 * the same delivery keep it open: it closes only when its count is 0
 * as it hears the `Left({ count: 0 })`. Opt-in refcounting, built on its
 * audience's presence: closing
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
 * 	subscribe,
 * } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const shared = closeWhenUnobserved(receiver);
 * const subscription = subscribe(shared, () => {});
 * assertEquals(unionKinds(lifetime(shared).phase()), "Alive");
 *
 * subscription.close();
 * assertEquals(unionKinds(lifetime(shared).phase()), "Ended");
 * assertEquals(unionKinds(lifetime(receiver).phase()), "Alive");
 * ```
 */
export function closeWhenUnobserved<T, R>(
	self: Receiver<T, R>,
): Receiver<T, R> {
	const view = operator({
		source: self,
		label: "closeWhenUnobserved",
		start: (sink: OperatorSink<T, R>) => {
			return {
				observer: (signal: Signal<T, R>) => {
					match(signal)({ Next: sink.send, Ended: sink.forward });
				},
			};
		},
	});
	let observed = false;
	const { observers, presence } = audience(view);
	const listening = presence();
	subscribe(listening, (signal) => {
		if (!isNext(signal)) return;
		const event = unwrap(signal);
		if (isJoined(event)) {
			observed = true;
		} else if (observed && count(event) === 0 && observers() === 0) {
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

/**
 * The kernel of a receiver, sender or operator sink nun built, or
 * `undefined`. A class check only routes the view; opening its box is the
 * proof.
 */
function kernelOf(
	view: Receiver<unknown, unknown> | Sender<never> | OperatorSink<never, never>,
): { readonly audience: Audience } | undefined {
	if (view instanceof Receiver) return tryReceiver(view);
	if (view instanceof Sender) return trySender(view);
	return trySink(view);
}

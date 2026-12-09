/**
 * Who's listening to a receiver: `observers`, the count now, and
 * `presence`, a stream of its changes.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import type { Ending } from "@/src/ending/mini/core.ts";
import { CENSUS } from "@/src/kernel/nun.ts";
import type { Presence } from "@/src/presence/mini/core.ts";
import { MINI_PRESENCE, presenceOf } from "./census.ts";
import type { Receiver } from "./core.ts";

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
 * - **Trampolined.** A change made while the node is delivering is heard
 *   once that delivery has finished, never in the middle of it.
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

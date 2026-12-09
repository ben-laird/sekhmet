/**
 * Main's `presence`: who's listening to a receiver, as a main receiver of
 * main `Presence`s, ending with a main `Ending`.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import type { Ending } from "@/src/ending/main/mod.ts";
import { CENSUS } from "@/src/kernel/nun.ts";
import type { Presence } from "@/src/presence/main/mod.ts";
import { presenceOf } from "@/src/receiver/mini/census.ts";
import type { Receiver } from "@/src/receiver/mini/core.ts";
import { MAIN_PRESENCE } from "./forms.ts";
import { Receiver as MainReceiver } from "./receiver.ts";

/**
 * Who's listening, as a stream: a new main receiver of the node's main
 * `Presence`, `Joined({ count })` as an observer attaches and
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
 *   `observers()` but not the event, so during a delivery the two can
 *   differ: code that acts on a count (closing, pausing) checks
 *   `observers()` when it hears the event, as `closeWhenUnobserved` does.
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
 * @returns A main receiver of who's listening to it
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const counts: number[] = [];
 * receiver.presence().subscribe((signal) => {
 * 	signal.inspect((presence) => void counts.push(presence.count()));
 * });
 *
 * const subscription = receiver.subscribe(() => {});
 * subscription.close();
 * assertEquals(counts, [0, 1, 0]);
 * ```
 */
export function presence<T, R>(
	self: Receiver<T, R>,
): MainReceiver<Presence, Ending> {
	const params = getStructParams(self);
	return MainReceiver.fromMini(
		presenceOf({
			census: params[CENSUS],
			panics: params.panics,
			forms: MAIN_PRESENCE,
		}),
	);
}

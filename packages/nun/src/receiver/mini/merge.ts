/**
 * Fan-in: `merge`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { Nun } from "@/src/kernel/nun.ts";
import type { Subscription } from "@/src/subscription/subscription.ts";
import { type Receiver, subscribe } from "./core.ts";
import { receiverOf } from "./node.ts";

/**
 * Merges receivers into one, interleaving their values in the order they
 * arrive. Its error type is the union of its arms'. A sum, so it never glitches and needs no policy for values.
 * Its terminals:
 *
 * - **An arm's `Done` or `Closed` retires that arm.** The merge ends when
 *   its last arm does, with that arm's terminal as is: `Done`, or
 *   `Closed` with its `by` intact.
 * - **An arm's `Failed` or `Panicked` ends the merge at once** with that
 *   terminal, and the merge stops hearing its other arms.
 *
 * Closing the merged receiver stops it hearing every arm; the arms
 * themselves are untouched. It runs under `self`'s panic runtime.
 *
 * @template T The type of `self`'s values
 * @template E The type of `self`'s errors
 * @template U The type of the other arms' values
 * @template F The type of the other arms' errors
 * @param self The first arm
 * @param others The other arms
 * @returns A receiver of every arm's values
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { channel } from "@sekhmet/nun/channel";
 * import { merge, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const panics = definePanicRuntime();
 * const numbers = channel<number>({ panics });
 * const words = channel<string>({ panics });
 * const heard: string[] = [];
 * subscribe(merge(numbers.receiver, words.receiver), (signal) => {
 * 	heard.push(match(signal)({
 * 		Next: (value) => String(value),
 * 		Done: () => "done",
 * 		Failed: () => "failed",
 * 		Closed: ({ by }) => `closed by ${by}`,
 * 		Panicked: () => "panicked",
 * 	}));
 * });
 *
 * numbers.sender.send(1);
 * words.sender.send("two");
 * numbers.sender.done();
 * words.sender.close();
 * assertEquals(heard, ["1", "two", "closed by sender"]);
 * ```
 */
export function merge<T, E, U = T, F = E>(
	self: Receiver<T, E>,
	...others: readonly Receiver<U, F>[]
): Receiver<T | U, E | F> {
	const { panics } = getStructParams(self);
	const node = new Nun<T | U, E | F>(panics.catchUnwind);
	const arms: readonly Receiver<T | U, E | F>[] = [self, ...others];
	const subscriptions: Subscription<E | F>[] = [];
	let live = arms.length;
	let failed = false;
	const closeArms = (): void => {
		for (const subscription of subscriptions) {
			subscription.close();
		}
	};
	for (const arm of arms) {
		subscriptions.push(
			subscribe(arm, (signal) => {
				match(signal)({
					Next: () => {
						node.deliver(signal);
					},
					Failed: () => {
						failed = true;
						node.deliver(signal);
						closeArms();
					},
					Panicked: () => {
						failed = true;
						node.deliver(signal);
						closeArms();
					},
					Done: () => {
						live -= 1;
						if (live === 0) {
							node.deliver(signal);
						}
					},
					Closed: () => {
						live -= 1;
						if (live === 0) {
							node.deliver(signal);
						}
					},
				});
			}),
		);
	}
	if (failed) {
		closeArms();
	}
	return receiverOf({ node, panics, release: closeArms });
}

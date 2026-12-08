/**
 * Fan-in: `merge`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { isPanicked } from "@sekhmet/panic/outcome/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { Nun } from "@/src/kernel/nun.ts";
import type { Subscription } from "@/src/subscription/subscription.ts";
import {
	type Receiver,
	type ReceiverEnd,
	type ReceiverValue,
	subscribe,
} from "./core.ts";
import { isErrEnd } from "./failure.ts";
import { receiverOf } from "./node.ts";

/**
 * Merges receivers into one, interleaving their values in the order they
 * arrive. Its end type is the union of its arms'. A sum, so it never
 * glitches and needs no policy for values. Its ends:
 *
 * - **An arm's clean end retires that arm** (`Ok(Done())`,
 *   `Ok(Closed({ by }))`). The merge ends when its last arm does, with
 *   that arm's end as is, so `Closed`'s `by` is never lost.
 * - **An arm's failed end ends the merge at once** (`Panicked`, or
 *   `failFast`'s `Ok(Err(error))`), and the merge stops hearing its other
 *   arms.
 *
 * Closing the merged receiver stops it hearing every arm; the arms
 * themselves are untouched. It runs under `self`'s panic runtime.
 *
 * @template T The type of `self`'s values
 * @template R The type of `self`'s end
 * @template Others The other arms, each its own receiver type
 * @param self The first arm
 * @param others The other arms
 * @returns A receiver of every arm's values
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { channel, merge, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const panics = definePanicRuntime();
 * const numbers = channel<number>({ panics });
 * const words = channel<number>({ panics });
 * const heard: string[] = [];
 * subscribe(merge(numbers.receiver, words.receiver), (signal) => {
 * 	heard.push(unionKinds(signal));
 * });
 *
 * numbers.sender.send(1);
 * words.sender.send(2);
 * numbers.sender.done();
 * words.sender.close();
 * assertEquals(heard, ["Next", "Next", "Ended"]);
 * ```
 */
export function merge<
	T,
	R,
	Others extends readonly Receiver<unknown, unknown>[],
>(
	self: Receiver<T, R>,
	...others: Others
): Receiver<T | ReceiverValue<Others[number]>, R | ReceiverEnd<Others[number]>>;
export function merge<T, R>(
	self: Receiver<T, R>,
	...others: readonly Receiver<T, R>[]
): Receiver<T, R> {
	const { panics, closed } = getStructParams(self);
	const node = new Nun<T, R>({ panics });
	const arms: readonly Receiver<T, R>[] = [self, ...others];
	const subscriptions: Subscription<R>[] = [];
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
					Ended: (outcome) => {
						if (isPanicked(outcome) || isErrEnd(outcome)) {
							failed = true;
							node.deliver(signal);
							closeArms();
							return;
						}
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
	return receiverOf({ node, panics, closed, release: closeArms });
}

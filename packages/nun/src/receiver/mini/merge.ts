/**
 * Fan-in: `merge`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { isPanicked, type Outcome } from "@sekhmet/panic/outcome/mini";
import type { Ending } from "@/src/ending/mini/core.ts";
import type { Presence } from "@/src/presence/mini/core.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import type { Subscription } from "@/src/subscription/mini/subscription.ts";
import { presentMini } from "./census.ts";
import {
	type Receiver,
	type ReceiverEnd,
	type ReceiverValue,
	subscribe,
} from "./core.ts";
import { isErrEnd } from "./failure.ts";
import { operate, STARTED } from "./operate.ts";

/**
 * What an arm's `Err` end does to a merge: `"stop"` (the default) ends the
 * merge at once with it; `"drain"` retires only that arm, and once every
 * arm has ended, the merge ends with the first `Err` it retired.
 */
export type MergeOnErr = "stop" | "drain";

/**
 * A merge's inputs and its policy for an arm's `Err` end.
 *
 * @template Inputs The other arms, as a tuple
 */
export interface MergeOptions<
	Inputs extends readonly Receiver<unknown, unknown>[],
> {
	/** The other arms. */
	readonly inputs: Inputs;
	/** What an arm's `Err` end does (default `"stop"`). */
	readonly onErr?: MergeOnErr;
}

/** A merge's other arms and `Err` policy, from either form. */
function armsOf<T, R>(
	inputs:
		| readonly Receiver<T, R>[]
		| {
				readonly inputs: readonly Receiver<T, R>[];
				readonly onErr?: MergeOnErr;
		  },
): { readonly others: readonly Receiver<T, R>[]; readonly onErr: MergeOnErr } {
	if ("inputs" in inputs) {
		return { others: inputs.inputs, onErr: inputs.onErr ?? "stop" };
	}
	return { others: inputs, onErr: "stop" };
}

/**
 * Merges receivers into one, interleaving their values in the order they
 * arrive. Its value and end types are the unions of its arms'. A sum, so
 * it never glitches and needs no policy for values. Its ends:
 *
 * - **An arm's clean end retires that arm** (`Ok(Done())`,
 *   `Ok(Closed({ by }))`). The merge ends when its last arm does, with
 *   that arm's end as is, so `Closed`'s `by` is never lost.
 * - **An arm's `Err` end** (`failFast`'s `Ok(Err(error))`) ends the merge
 *   at once, and the merge stops hearing its other arms. To keep the other
 *   arms going, pass `{ inputs, onErr: "drain" }`; or merge before
 *   `failFast`, so the arms' ends are all alike.
 * - **An arm's panic** (`Panicked`) always ends the merge at once.
 *
 * It hears `self` first, then the other arms in order, so of arms that had
 * already ended, the last one's end is the merge's. Closing the merged
 * receiver stops it hearing every arm; the arms themselves are untouched.
 * It is one observer of each arm, `self` included. It runs under `self`'s
 * panic runtime.
 *
 * @template T The type of `self`'s values
 * @template R The type of `self`'s end
 * @template Inputs The other arms, inferred as a tuple
 * @param self The first arm
 * @param inputs The other arms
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
 * const words = channel<string>({ panics });
 * const heard: string[] = [];
 * subscribe(merge(numbers.receiver, [words.receiver]), (signal) => {
 * 	heard.push(unionKinds(signal));
 * });
 *
 * numbers.sender.send(1);
 * words.sender.send("two");
 * numbers.sender.done();
 * words.sender.close();
 * assertEquals(heard, ["Next", "Next", "Ended"]);
 * ```
 */
export function merge<
	T,
	R,
	const Inputs extends readonly Receiver<unknown, unknown>[],
>(
	self: Receiver<T, R>,
	inputs: Inputs,
): Receiver<T | ReceiverValue<Inputs[number]>, R | ReceiverEnd<Inputs[number]>>;
/**
 * Merges receivers into one, as the array form does, with a policy for an
 * arm's `Err` end. With `onErr: "drain"`, an arm that ends with
 * `Ok(Err(error))` retires only itself; once every arm has ended, the
 * merge ends with the first `Err` it retired, so the order the arms end
 * in doesn't change the end, and the error isn't lost. A `Panicked` still
 * ends the merge at once. `onErr: "stop"` is the default.
 *
 * @template T The type of `self`'s values
 * @template R The type of `self`'s end
 * @template Inputs The other arms, inferred as a tuple
 * @param self The first arm
 * @param options The other arms, and what an arm's `Err` end does
 * @returns A receiver of every arm's values
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
 * import { channel, failFast, merge, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const panics = definePanicRuntime();
 * const left = channel<Result<number, string>>({ panics });
 * const right = channel<Result<number, string>>({ panics });
 * const heard: string[] = [];
 * const merged = merge(failFast(left.receiver), {
 * 	inputs: [failFast(right.receiver)],
 * 	onErr: "drain",
 * });
 * subscribe(merged, (signal) => void heard.push(unionKinds(signal)));
 *
 * left.sender.send(Err("offline"));
 * right.sender.send(Ok(2));
 * right.sender.done();
 * assertEquals(heard, ["Next", "Ended"]);
 * ```
 */
export function merge<
	T,
	R,
	const Inputs extends readonly Receiver<unknown, unknown>[],
>(
	self: Receiver<T, R>,
	options: MergeOptions<Inputs>,
): Receiver<T | ReceiverValue<Inputs[number]>, R | ReceiverEnd<Inputs[number]>>;
export function merge<T, R>(
	self: Receiver<T, R>,
	inputs:
		| readonly Receiver<T, R>[]
		| {
				readonly inputs: readonly Receiver<T, R>[];
				readonly onErr?: MergeOnErr;
		  },
): Receiver<T, R> {
	const { others, onErr } = armsOf(inputs);
	return operate<T, R, T, R, Receiver<Presence, Ending>>({
		source: self,
		carry: (end) => end,
		present: presentMini,
		start: (sink) => {
			const subscriptions: Subscription<R>[] = [];
			let live = 1 + others.length;
			let retired: Outcome<R> | undefined;
			let released = false;
			const hear = (signal: Signal<T, R>): void => {
				match(signal)({
					Next: sink.send,
					Ended: (outcome) => {
						const fails = isPanicked(outcome) || isErrEnd(outcome);
						if (fails && (onErr === "stop" || isPanicked(outcome))) {
							sink.end(outcome);
							return;
						}
						if (fails && retired === undefined) {
							retired = outcome;
						}
						live -= 1;
						if (live === 0) {
							sink.end(retired ?? outcome);
						}
					},
				});
			};
			return {
				// `self` is the source, so the operator's own observer hears it
				observer: hear,
				release: () => {
					released = true;
					for (const subscription of subscriptions) {
						subscription.close();
					}
				},
				// After `self`'s replay, so the last arm to replay an end wins
				[STARTED]: () => {
					for (const arm of others) {
						const subscription = subscribe(arm, hear);
						if (released) {
							subscription.close();
							return;
						}
						subscriptions.push(subscription);
					}
				},
			};
		},
	});
}

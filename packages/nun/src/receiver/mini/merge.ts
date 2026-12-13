/**
 * Fan-in: `merge`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import {
	isPanicked,
	type Outcome,
	Panicked,
	unwrapPanicked,
} from "@sekhmet/panic/outcome/mini";
import type { Signal } from "@/src/signal/mini/core.ts";
import type { Subscription } from "@/src/subscription/mini/subscription.ts";
import type { Receiver, ReceiverEnd, ReceiverValue } from "./core.ts";
import { isErrEnd } from "./failure.ts";
import {
	type Following,
	follow,
	following,
	operate,
	STARTED,
} from "./operate.ts";

/**
 * What a primary arm's `Err` end does to a merge: `"stop"` (the default)
 * ends the merge at once with it; `"drain"` retires only that arm, and
 * once every primary arm has ended, the merge ends with the first `Err` it
 * retired. A secondary arm's ends never end a merge, so this is only
 * about primaries.
 */
export type MergeOnErr = "stop" | "drain";

/**
 * What an arm is to a merge. A `"primary"` arm keeps the merge going: the
 * merge ends when its last primary arm does, with that arm's end. A
 * `"secondary"` arm is heard while a primary is live, then let go: the
 * merge unsubscribes from it and never closes it, so what it sends after
 * that reaches nobody. A feedback loop, a stream its own consumer writes
 * to, is a secondary arm.
 */
export type MergeMode = "primary" | "secondary";

/**
 * A merge arm with its mode spelled out. A bare receiver in a merge's
 * inputs is a primary arm, so this object is how a secondary arm is
 * written: `{ input: selfMetrics, mode: "secondary" }`.
 *
 * @template A The arm's receiver
 */
export interface MergeArm<
	A extends Receiver<unknown, unknown> = Receiver<unknown, unknown>,
> {
	/** The receiver the merge hears. */
	readonly input: A;
	/** Whether the arm keeps the merge going (`"primary"`) or not. */
	readonly mode: MergeMode;
}

/** One of a merge's inputs: a receiver (a primary arm) or a {@linkcode MergeArm}. */
export type MergeInput = Receiver<unknown, unknown> | MergeArm;

/**
 * The type of the values a merge input contributes: its receiver's.
 *
 * @template A The input type, a receiver or a {@linkcode MergeArm}
 */
export type MergeValue<A> = A extends { readonly input: infer I }
	? ReceiverValue<I>
	: ReceiverValue<A>;

/**
 * The type of the end a merge input contributes: a primary's end, or
 * `never` for a secondary arm, whose end is never the merge's.
 *
 * @template A The input type, a receiver or a {@linkcode MergeArm}
 */
export type MergeEnd<A> = A extends { readonly mode: "secondary" }
	? never
	: A extends { readonly input: infer I }
		? ReceiverEnd<I>
		: ReceiverEnd<A>;

/**
 * A merge's inputs and its policy for a primary arm's `Err` end.
 *
 * @template Inputs The other arms, as a tuple
 */
export interface MergeOptions<Inputs extends readonly MergeInput[]> {
	/** The other arms: receivers (primary) or {@linkcode MergeArm}s. */
	readonly inputs: Inputs;
	/** What a primary arm's `Err` end does (default `"stop"`). */
	readonly onErr?: MergeOnErr;
}

/** An input as the merge's implementation reads it. */
type LooseInput<T, R> = Receiver<T, R> | MergeArm<Receiver<T, R>>;

/** A merge's arms by mode, and its `Err` policy, from either form. */
function armsOf<T, R>(
	inputs:
		| readonly LooseInput<T, R>[]
		| {
				readonly inputs: readonly LooseInput<T, R>[];
				readonly onErr?: MergeOnErr;
		  },
): {
	readonly primaries: readonly Receiver<T, R>[];
	readonly secondaries: readonly Receiver<T, R>[];
	readonly onErr: MergeOnErr;
} {
	const list = "inputs" in inputs ? inputs.inputs : inputs;
	const onErr = "inputs" in inputs ? (inputs.onErr ?? "stop") : "stop";
	const primaries: Receiver<T, R>[] = [];
	const secondaries: Receiver<T, R>[] = [];
	for (const arm of list) {
		if (!("input" in arm)) {
			primaries.push(arm);
		} else if (arm.mode === "primary") {
			primaries.push(arm.input);
		} else {
			secondaries.push(arm.input);
		}
	}
	return { primaries, secondaries, onErr };
}

/**
 * Merges receivers into one, interleaving their values in the order they
 * arrive. Its value type is the union of its arms'; its end type is the
 * union of its primary arms'. A sum, so it never glitches and needs no
 * policy for values. Each input is a receiver, a primary arm, or a
 * {@linkcode MergeArm} that says its mode; `self` is always primary. Its
 * ends:
 *
 * - **A primary arm's clean end retires that arm** (`Ok(Done())`,
 *   `Ok(Closed({ by }))`). The merge ends when its last primary arm does,
 *   with that arm's end as is, so `Closed`'s `by` is never lost.
 * - **A primary arm's `Err` end** (`failFast`'s `Ok(Err(error))`) ends the
 *   merge at once, and the merge stops hearing its other arms. To keep the
 *   other arms going, pass `{ inputs, onErr: "drain" }`; or merge before
 *   `failFast`, so the arms' ends are all alike.
 * - **A secondary arm is let go when the primaries end:** the merge
 *   unsubscribes from it and never closes it, so a value sent to it after
 *   that reaches nobody (and, with no other observer, the send is `Ok`).
 *   Its clean or `Err` end retires only that arm. A feedback loop, a
 *   stream the merge's own consumer writes to, is a secondary arm, so it
 *   can't keep the merge from ending.
 * - **Any arm's panic** (`Panicked`) always ends the merge at once.
 *
 * It hears `self` first, then the other arms in order, primaries before
 * secondaries, so of primary arms that had already ended, the last one's
 * end is the merge's. Closing the merged receiver stops it hearing every
 * arm; the arms themselves are untouched. It is one observer of each arm,
 * `self` included. It runs under `self`'s panic runtime.
 *
 * @template T The type of `self`'s values
 * @template R The type of `self`'s end
 * @template Inputs The other arms, inferred as a tuple
 * @param self The first arm, a primary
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
 *
 * @example A feedback arm: the merge ends when its primary does
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { channel, merge, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const panics = definePanicRuntime();
 * const spans = channel<string>({ panics });
 * const selfMetrics = channel<string>({ panics });
 * const merged = merge(spans.receiver, [
 * 	{ input: selfMetrics.receiver, mode: "secondary" },
 * ]);
 * const heard: string[] = [];
 * subscribe(merged, (signal) => void heard.push(unionKinds(signal)));
 *
 * spans.sender.send("span");
 * selfMetrics.sender.send("exported 1");
 * spans.sender.done();
 * assertEquals(heard, ["Next", "Next", "Ended"]);
 * ```
 */
export function merge<T, R, const Inputs extends readonly MergeInput[]>(
	self: Receiver<T, R>,
	inputs: Inputs,
): Receiver<T | MergeValue<Inputs[number]>, R | MergeEnd<Inputs[number]>>;
/**
 * Merges receivers into one, as the array form does, with a policy for a
 * primary arm's `Err` end. With `onErr: "drain"`, a primary arm that ends
 * with `Ok(Err(error))` retires only itself; once every primary arm has
 * ended, the merge ends with the first `Err` it retired, so the order the
 * arms end in doesn't change the end, and the error isn't lost. A
 * `Panicked` still ends the merge at once. `onErr: "stop"` is the default.
 *
 * @template T The type of `self`'s values
 * @template R The type of `self`'s end
 * @template Inputs The other arms, inferred as a tuple
 * @param self The first arm, a primary
 * @param options The other arms, and what a primary arm's `Err` end does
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
export function merge<T, R, const Inputs extends readonly MergeInput[]>(
	self: Receiver<T, R>,
	options: MergeOptions<Inputs>,
): Receiver<T | MergeValue<Inputs[number]>, R | MergeEnd<Inputs[number]>>;
export function merge<T, R>(
	self: Receiver<T, R>,
	inputs:
		| readonly LooseInput<T, R>[]
		| {
				readonly inputs: readonly LooseInput<T, R>[];
				readonly onErr?: MergeOnErr;
		  },
): Receiver<T, R> {
	const { primaries, secondaries, onErr } = armsOf(inputs);
	return operate<T, R, T, R, Following<T, R>>({
		source: self,
		label: "merge",
		carry: (end) => end,
		sinkOf: following,
		start: ({ sink, into }) => {
			const subscriptions: Subscription<R>[] = [];
			let live = 1 + primaries.length;
			let retired: Outcome<R> | undefined;
			let released = false;
			const hearPrimary = (signal: Signal<T, R>): void => {
				match(signal)({
					Next: sink.send,
					Ended: (outcome) => {
						const fails = isPanicked(outcome) || isErrEnd(outcome);
						if (fails && (onErr === "stop" || isPanicked(outcome))) {
							sink.forward(outcome);
							return;
						}
						if (fails && retired === undefined) {
							retired = outcome;
						}
						live -= 1;
						if (live === 0) {
							sink.forward(retired ?? outcome);
						}
					},
				});
			};
			// A secondary's end is never the merge's: only a panic, a bug, ends it
			const hearSecondary = (signal: Signal<T, R>): void => {
				match(signal)({
					Next: sink.send,
					Ended: (outcome) => {
						if (isPanicked(outcome)) {
							sink.forward(Panicked<R>(unwrapPanicked(outcome)));
						}
					},
				});
			};
			const followArm = (
				arm: Receiver<T, R>,
				observer: typeof hearPrimary,
			): boolean => {
				const subscription = follow({ source: arm, into, observer });
				if (released) {
					subscription.close();
					return false;
				}
				subscriptions.push(subscription);
				return true;
			};
			return {
				// `self` is the source, so the operator's own observer hears it
				observer: hearPrimary,
				release: () => {
					released = true;
					for (const subscription of subscriptions) {
						subscription.close();
					}
				},
				// After `self`'s replay, so the last arm to replay an end wins
				[STARTED]: () => {
					for (const arm of primaries) {
						if (!followArm(arm, hearPrimary)) return;
					}
					for (const arm of secondaries) {
						if (!followArm(arm, hearSecondary)) return;
					}
				},
			};
		},
	});
}

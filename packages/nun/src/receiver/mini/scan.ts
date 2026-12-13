/**
 * A running fold: `scan`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import type { Receiver } from "./core.ts";
import { operator } from "./operator.ts";

/**
 * How {@linkcode scan} folds: where it starts, and how each value moves it
 * on.
 *
 * @template T The type of the values
 * @template A The type of the accumulated value
 */
export interface ScanOptions<in T, A> {
	/** The accumulated value before the first value arrives; never sent. */
	readonly initial: A;
	/** Folds one value into the accumulated value, returning the next one. */
	readonly step: (accumulated: A, value: T) => A;
}

/**
 * A running fold: sends the accumulated value after each value, starting
 * from `initial` and moving on by `step`, as RxJS's `scan` and an array's
 * `reduce` that shows its work. `1, 2, 3` summed from `0` becomes
 * `1, 3, 6`. Reach for it when what you want is the state so far (a
 * running total, a count, the latest view of a set of updates) rather than
 * each value on its own.
 *
 * `initial` itself is never sent: the output starts quiet, and its first
 * value is `step(initial, first)`. The accumulated value is the output's
 * own state, so each receiver `scan` returns folds from `initial` on its
 * own; keep `initial` immutable, or each output shares it. The end passes
 * through. A `step` that throws ends the output with
 * `Ended(Panicked(payload))`, as `map` does.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @template A The type of the accumulated value
 * @param self The receiver
 * @param options Where the fold starts, and how each value moves it on
 * @returns A receiver of the accumulated value after each value
 *
 * @example A running total
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, scan, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * const totals = scan(receiver, { initial: 0, step: (sum, n) => sum + n });
 * subscribe(totals, (signal) => {
 * 	match(signal)({
 * 		Next: (total) => void heard.push(total),
 * 		Ended: () => undefined,
 * 	});
 * });
 *
 * for (const n of [1, 2, 3]) sender.send(n);
 * assertEquals(heard, [1, 3, 6]);
 * ```
 *
 * @example The latest view of a set of updates
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, scan, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * type Update = { readonly user: string; readonly online: boolean };
 *
 * const { sender, receiver } = channel<Update>({ panics: definePanicRuntime() });
 * const online = scan(receiver, {
 * 	initial: new Set<string>(),
 * 	step: (users, { user, online }) => {
 * 		const next = new Set(users);
 * 		if (online) {
 * 			next.add(user);
 * 		} else {
 * 			next.delete(user);
 * 		}
 * 		return next;
 * 	},
 * });
 * const counts: number[] = [];
 * subscribe(online, (signal) => {
 * 	match(signal)({
 * 		Next: (users) => void counts.push(users.size),
 * 		Ended: () => undefined,
 * 	});
 * });
 *
 * sender.send({ user: "ada", online: true });
 * sender.send({ user: "lin", online: true });
 * sender.send({ user: "ada", online: false });
 * assertEquals(counts, [1, 2, 1]);
 * ```
 */
export function scan<T, R, A>(
	self: Receiver<T, R>,
	options: ScanOptions<T, A>,
): Receiver<A, R> {
	const { initial, step } = options;
	return operator<T, R, A>({
		source: self,
		label: "scan",
		start: (sink) => {
			let accumulated = initial;
			return {
				observer: (signal) => {
					match(signal)({
						Next: (value) => {
							accumulated = step(accumulated, value);
							sink.send(accumulated);
						},
						Ended: sink.forward,
					});
				},
			};
		},
	});
}

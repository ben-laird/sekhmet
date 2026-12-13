/**
 * Dropping repeats: `distinct`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import type { Receiver } from "./core.ts";
import { operator } from "./operator.ts";

/**
 * How {@linkcode distinct} compares a value with the last one it passed.
 *
 * @template T The type of the values
 */
export interface DistinctOptions<in T> {
	/**
	 * Whether `next` is the same as `previous`, the last value passed, so
	 * `next` is dropped; by default `Object.is`.
	 */
	readonly equals?: (previous: T, next: T) => boolean;
}

/**
 * Drops each value equal to the last value it passed, so only changes pass:
 * `1, 1, 2, 2, 1` becomes `1, 2, 1`, as RxJS's `distinctUntilChanged`
 * does. Values are compared with `equals`, `Object.is` by default. A
 * dropped value is never compared with, so a tolerance `equals` works as a
 * jitter filter: with `|a - b| < 5`, `0, 3, 6, 9, 12` becomes `0, 6, 12`,
 * and a slow drift still passes once it has moved far enough. The last
 * value passed is the output's own state, so each receiver `distinct`
 * returns compares from its own first value; the end passes through.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver
 * @param options How to compare a value with the last one passed
 * @returns A receiver of the values that differ from the last one passed
 *
 * @example Only changes pass
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, distinct, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * subscribe(distinct(receiver), (signal) => {
 * 	match(signal)({
 * 		Next: (tab) => void heard.push(tab),
 * 		Ended: () => undefined,
 * 	});
 * });
 *
 * for (const tab of ["home", "home", "settings", "home"]) sender.send(tab);
 * assertEquals(heard, ["home", "settings", "home"]);
 * ```
 *
 * @example A tolerance filters jitter
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, distinct, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * const moved = distinct(receiver, { equals: (a, b) => Math.abs(a - b) < 5 });
 * subscribe(moved, (signal) => {
 * 	match(signal)({
 * 		Next: (metres) => void heard.push(metres),
 * 		Ended: () => undefined,
 * 	});
 * });
 *
 * for (const metres of [0, 3, 6, 9, 12]) sender.send(metres);
 * assertEquals(heard, [0, 6, 12]);
 * ```
 */
export function distinct<T, R>(
	self: Receiver<T, R>,
	options?: DistinctOptions<T>,
): Receiver<T, R> {
	const equals = options?.equals ?? Object.is;
	return operator<T, R, T>({
		source: self,
		label: "distinct",
		start: (sink) => {
			let last: { readonly value: T } | undefined;
			return {
				observer: (signal) => {
					match(signal)({
						Next: (value) => {
							if (last !== undefined && equals(last.value, value)) return;
							last = { value };
							sink.send(value);
						},
						Ended: sink.forward,
					});
				},
			};
		},
	});
}

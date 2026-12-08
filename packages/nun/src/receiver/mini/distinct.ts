/**
 * Dropping repeats: `distinct`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import type { Receiver } from "./core.ts";
import { operator } from "./operator.ts";

/**
 * How {@linkcode distinct} compares a value with the one before it.
 *
 * @template T The type of the values
 */
export interface DistinctOptions<in T> {
	/**
	 * Whether two values are the same, so the second is dropped; by default
	 * `Object.is`.
	 */
	readonly equals?: (previous: T, next: T) => boolean;
}

/**
 * Drops each value equal to the one just before it, so only changes pass:
 * `1, 1, 2, 2, 1` becomes `1, 2, 1`. Values are compared with `equals`,
 * `Object.is` by default. The last value is the output's own state, so
 * each receiver `distinct` returns compares from its own first value; the
 * end passes through.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver
 * @param options How to compare a value with the one before it
 * @returns A receiver of the values that differ from the one before them
 *
 * @example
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
 */
export function distinct<T, R>(
	self: Receiver<T, R>,
	options?: DistinctOptions<T>,
): Receiver<T, R> {
	const equals = options?.equals ?? Object.is;
	return operator<T, R, T>({
		source: self,
		start: (sink) => {
			let last: { readonly value: T } | undefined;
			return {
				observer: (signal) => {
					match(signal)({
						Next: (value) => {
							const repeated = last !== undefined && equals(last.value, value);
							last = { value };
							if (!repeated) sink.send(value);
						},
						Ended: sink.end,
					});
				},
			};
		},
	});
}

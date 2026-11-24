/**
 * Transforming a signal's value: `map`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { Closed, Done, Failed, Next, type Signal } from "./core.ts";

/**
 * Maps a `Next` signal's value, and passes a terminal through unchanged.
 *
 * @template T The type of the values
 * @template U The type of the mapped values
 * @param self The signal
 * @param mapping Maps the value
 * @returns `Next(mapping(value))`, or the same kind of terminal
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done, map, Next } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(map(Next(21), (n) => n * 2), Next(42));
 * assertEquals(map(Done(), (n: number) => n * 2), Done());
 * ```
 */
export function map<T, U>(
	self: Signal<T>,
	mapping: (value: T) => U,
): Signal<U> {
	return match(self)({
		Next: (value): Signal<U> => Next(mapping(value)),
		Done: () => Done(),
		Failed: (error) => Failed(error),
		Closed: (closing) => Closed(closing),
	});
}

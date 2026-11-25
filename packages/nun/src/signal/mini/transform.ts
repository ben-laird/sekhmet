/**
 * Transforming a signal's value: `map`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { Closed, Done, Failed, Next, Panicked, type Signal } from "./core.ts";

/**
 * Maps a `Next` signal's value, and passes a terminal through unchanged.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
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
export function map<T, E, U>(
	self: Signal<T, E>,
	mapping: (value: T) => U,
): Signal<U, E> {
	return match(self)({
		Next: (value): Signal<U, E> => Next(mapping(value)),
		Done: () => Done(),
		Failed: (error) => Failed(error),
		Closed: (closing) => Closed(closing),
		Panicked: (payload) => Panicked(payload),
	});
}

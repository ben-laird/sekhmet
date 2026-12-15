/**
 * `through`, which hands a receiver to a function, so an operator of your
 * own joins a chain of methods.
 *
 * @module
 */

import type { Receiver } from "./core.ts";

/**
 * Hands the receiver to `fn` and returns what it returns. It is usually just
 * a clean way to compose your own operators (ones built with
 * `operator({ source, start })`) into a method chain: main's
 * `receiver.map(f).through(stamp({ scheduler }))` reads in order, where
 * `stamp({ scheduler })(receiver.map(f))` reads inside out. Since `fn` may
 * return anything, a one-off step works too.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @template U What `fn` returns
 * @param self The receiver
 * @param fn What to pass it through
 * @returns What `fn` returned
 */
export function through<T, R, U>(
	self: Receiver<T, R>,
	fn: (receiver: Receiver<T, R>) => U,
): U {
	return fn(self);
}

/**
 * Reading what a signal holds as an `Option`: `ended`. A value is read
 * with `unwrap`, `unwrapOr` or a match; there is no `next()` accessor, so
 * a signal never looks like an iterator.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import type { Signal, SignalEnd } from "./core.ts";

/**
 * Reads how the stream ended.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal to read
 * @returns `Some(outcome)` for `Ended`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, ended, Next } from "@sekhmet/nun/signal/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(isSome(ended(Ended(Ok(Done())))), true);
 * assertEquals(isNone(ended(Next(1))), true);
 * ```
 */
export function ended<T, R>(self: Signal<T, R>): Option<Outcome<R>>;
/**
 * `ended` on a signal read as a whole, main or mini: its value and end
 * types come from `S` ({@linkcode SignalValue}, {@linkcode SignalEnd}), so a
 * main `Signal` with an object payload infers them. The first overload,
 * generic in `T` and `R`, takes explicit type arguments and generic signals.
 *
 * @template S The signal type
 * @param self The signal to read
 * @returns `Some(outcome)` for `Ended`, otherwise `None`
 */
export function ended<S extends Signal<unknown, unknown>>(
	self: S,
): Option<Outcome<SignalEnd<S>>>;
export function ended<T, R>(self: Signal<T, R>): Option<Outcome<R>> {
	return match(self)({
		Next: () => None<Outcome<R>>(),
		Ended: (outcome) => Some(outcome),
	});
}

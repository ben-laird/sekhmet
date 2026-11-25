/**
 * Reading what a signal holds as an `Option`: `next`, `failed`, `closed`
 * and `panicked`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Closing, Signal } from "./core.ts";

/**
 * Reads the signal's value.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal to read
 * @returns `Some(value)` for `Next`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrapOr } from "@sekhmet/enum/option/mini";
 * import { Done, Next, next } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(unwrapOr(next(Next(1)), 0), 1);
 * assertEquals(isNone(next(Done())), true);
 * ```
 */
export function next<T, E>(self: Signal<T, E>): Option<T> {
	return match(self)({
		Next: (value) => Some(value),
		Done: () => None<T>(),
		Failed: () => None<T>(),
		Closed: () => None<T>(),
		Panicked: () => None<T>(),
	});
}

/**
 * Reads the error the producer failed with.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal to read
 * @returns `Some(error)` for `Failed`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Failed, failed, Next } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(unwrap(failed(Failed("offline"))), "offline");
 * assertEquals(isNone(failed(Next(1))), true);
 * ```
 */
export function failed<T, E>(self: Signal<T, E>): Option<E> {
	return match(self)({
		Next: () => None<E>(),
		Done: () => None<E>(),
		Failed: (error) => Some(error),
		Closed: () => None<E>(),
		Panicked: () => None<E>(),
	});
}

/**
 * Reads who severed the connection.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal to read
 * @returns `Some(closing)` for `Closed`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Closed, closed, Done } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(unwrap(closed(Closed({ by: "sender" }))), { by: "sender" });
 * assertEquals(isNone(closed(Done())), true);
 * ```
 */
export function closed<T, E>(self: Signal<T, E>): Option<Closing> {
	return match(self)({
		Next: () => None<Closing>(),
		Done: () => None<Closing>(),
		Failed: () => None<Closing>(),
		Closed: (closing) => Some(closing),
		Panicked: () => None<Closing>(),
	});
}

/**
 * Reads what a bug upstream threw.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal to read
 * @returns `Some(payload)` for `Panicked`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Done, Panicked, panicked } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(unwrap(panicked(Panicked("bug"))), "bug");
 * assertEquals(isNone(panicked(Done())), true);
 * ```
 */
export function panicked<T, E>(self: Signal<T, E>): Option<unknown> {
	return match(self)({
		Next: () => None<unknown>(),
		Done: () => None<unknown>(),
		Failed: () => None<unknown>(),
		Closed: () => None<unknown>(),
		Panicked: (payload) => Some(payload),
	});
}

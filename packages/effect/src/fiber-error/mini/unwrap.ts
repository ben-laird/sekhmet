/**
 * Getting a value out of a fiber error: for `Failed` and `Panicked`, `expect…` and
 * `unwrap…` return what it holds and panic otherwise, and `unwrap…Or` and
 * `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { panic } from "@sekhmet/panic/mini/core";
import type { FiberError } from "./core.ts";

/**
 * Returns the typed error of `Failed`, or panics with `message` otherwise.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Failed`
 * @returns The typed error
 * @throws {Panic} With `message`, and the value as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Cancelled, expectFailed, Failed, type FiberError } from "@sekhmet/effect/fiber-error/mini";
 *
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Failed(error);
 * const other: FiberError<string> = Cancelled();
 *
 * assertEquals(expectFailed(held, "must be Failed"), error);
 * assertThrows(() => expectFailed(other, "must be Failed"), Error, "must be Failed");
 * ```
 */
export function expectFailed<T>(self: FiberError<T>, message: string): T {
	return match(self)({
		Failed: (value) => value,
		Cancelled: () => panic({ message, cause: self }),
		Panicked: () => panic({ message, cause: self }),
	});
}

/**
 * Returns the typed error of `Failed`, or panics otherwise. Prefer
 * {@linkcode expectFailed}, whose message says why it should be `Failed`.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @returns The typed error
 * @throws {Panic} FiberError unwrapFailed failed!, with the value as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Cancelled, Failed, type FiberError, unwrapFailed } from "@sekhmet/effect/fiber-error/mini";
 *
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Failed(error);
 * const other: FiberError<string> = Cancelled();
 *
 * assertEquals(unwrapFailed(held), error);
 * assertThrows(() => unwrapFailed(other), Error, "FiberError unwrapFailed failed!");
 * ```
 */
export function unwrapFailed<T>(self: FiberError<T>): T {
	return expectFailed(self, "FiberError unwrapFailed failed!");
}

/**
 * Returns the typed error of `Failed`, or `fallback` otherwise.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @param fallback What to return if it is not `Failed`
 * @returns The typed error, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cancelled, Failed, type FiberError, unwrapFailedOr } from "@sekhmet/effect/fiber-error/mini";
 *
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Failed(error);
 * const other: FiberError<string> = Cancelled();
 *
 * assertEquals(unwrapFailedOr(held, "none"), error);
 * assertEquals(unwrapFailedOr(other, error), error);
 * ```
 */
export function unwrapFailedOr<T>(self: FiberError<T>, fallback: T): T {
	return match(self)({
		Failed: (value) => value,
		Cancelled: () => fallback,
		Panicked: () => fallback,
	});
}

/**
 * Returns the typed error of `Failed`, or computes one from the value otherwise.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @param fallback Computes the result from the value, if it is not `Failed`
 * @returns The typed error, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cancelled, Failed, type FiberError, unwrapFailedOrElse } from "@sekhmet/effect/fiber-error/mini";
 *
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Failed(error);
 * const other: FiberError<string> = Cancelled();
 *
 * assertEquals(unwrapFailedOrElse(held, () => ("none")), error);
 * assertEquals(unwrapFailedOrElse(other, () => error), error);
 * ```
 */
export function unwrapFailedOrElse<T>(
	self: FiberError<T>,
	fallback: (other: FiberError<T>) => T,
): T {
	return match(self)({
		Failed: (value) => value,
		Cancelled: () => fallback(self),
		Panicked: () => fallback(self),
	});
}

/**
 * Returns the thrown exception of `Panicked`, or panics with `message` otherwise.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Panicked`
 * @returns The thrown exception
 * @throws {Panic} With `message`, and the value as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectPanicked, Failed, type FiberError, Panicked } from "@sekhmet/effect/fiber-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Panicked(exception);
 * const other: FiberError<string> = Failed(error);
 *
 * assertEquals(expectPanicked(held, "must be Panicked"), exception);
 * assertThrows(() => expectPanicked(other, "must be Panicked"), Error, "must be Panicked");
 * ```
 */
export function expectPanicked<T>(
	self: FiberError<T>,
	message: string,
): unknown {
	return match(self)({
		Failed: () => panic({ message, cause: self }),
		Cancelled: () => panic({ message, cause: self }),
		Panicked: (value) => value,
	});
}

/**
 * Returns the thrown exception of `Panicked`, or panics otherwise. Prefer
 * {@linkcode expectPanicked}, whose message says why it should be `Panicked`.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @returns The thrown exception
 * @throws {Panic} FiberError unwrapPanicked failed!, with the value as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Failed, type FiberError, Panicked, unwrapPanicked } from "@sekhmet/effect/fiber-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Panicked(exception);
 * const other: FiberError<string> = Failed(error);
 *
 * assertEquals(unwrapPanicked(held), exception);
 * assertThrows(() => unwrapPanicked(other), Error, "FiberError unwrapPanicked failed!");
 * ```
 */
export function unwrapPanicked<T>(self: FiberError<T>): unknown {
	return expectPanicked(self, "FiberError unwrapPanicked failed!");
}

/**
 * Returns the thrown exception of `Panicked`, or `fallback` otherwise.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @param fallback What to return if it is not `Panicked`
 * @returns The thrown exception, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, type FiberError, Panicked, unwrapPanickedOr } from "@sekhmet/effect/fiber-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Panicked(exception);
 * const other: FiberError<string> = Failed(error);
 *
 * assertEquals(unwrapPanickedOr(held, "none"), exception);
 * assertEquals(unwrapPanickedOr(other, exception), exception);
 * ```
 */
export function unwrapPanickedOr<T>(
	self: FiberError<T>,
	fallback: unknown,
): unknown {
	return match(self)({
		Failed: () => fallback,
		Cancelled: () => fallback,
		Panicked: (value) => value,
	});
}

/**
 * Returns the thrown exception of `Panicked`, or computes one from the value otherwise.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @param fallback Computes the result from the value, if it is not `Panicked`
 * @returns The thrown exception, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, type FiberError, Panicked, unwrapPanickedOrElse } from "@sekhmet/effect/fiber-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Panicked(exception);
 * const other: FiberError<string> = Failed(error);
 *
 * assertEquals(unwrapPanickedOrElse(held, () => ("none")), exception);
 * assertEquals(unwrapPanickedOrElse(other, () => exception), exception);
 * ```
 */
export function unwrapPanickedOrElse<T>(
	self: FiberError<T>,
	fallback: (other: FiberError<T>) => unknown,
): unknown {
	return match(self)({
		Failed: () => fallback(self),
		Cancelled: () => fallback(self),
		Panicked: (value) => value,
	});
}

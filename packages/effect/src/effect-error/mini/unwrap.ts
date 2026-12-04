/**
 * Getting a value out of an effect error: for `Failed` and `ExceptionOccurred`, `expect…` and
 * `unwrap…` return what it holds and panic otherwise, and `unwrap…Or` and
 * `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type { EffectError } from "./core.ts";

/**
 * Returns the typed error of `Failed`, or panics with `message` otherwise.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Failed`
 * @returns The typed error
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { type EffectError, ExceptionOccurred, expectFailed, Failed } from "@sekhmet/effect/effect-error/mini";
 *
 * const error: string = "not found";
 * const exception: unknown = new Error("boom");
 *
 * const held: EffectError<string> = Failed(error);
 * const other: EffectError<string> = ExceptionOccurred(exception);
 *
 * assertEquals(expectFailed(held, "must be Failed"), error);
 * assertThrows(() => expectFailed(other, "must be Failed"), Panic, "must be Failed");
 * ```
 */
export function expectFailed<T>(self: EffectError<T>, message: string): T {
	assertIsolated(self, "Failed", message);

	return union(self);
}

/**
 * Returns the typed error of `Failed`, or panics otherwise. Prefer
 * {@linkcode expectFailed}, whose message says why it should be `Failed`.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @returns The typed error
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with the message `EffectError unwrapFailed failed!`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { type EffectError, ExceptionOccurred, Failed, unwrapFailed } from "@sekhmet/effect/effect-error/mini";
 *
 * const error: string = "not found";
 * const exception: unknown = new Error("boom");
 *
 * const held: EffectError<string> = Failed(error);
 * const other: EffectError<string> = ExceptionOccurred(exception);
 *
 * assertEquals(unwrapFailed(held), error);
 * assertThrows(() => unwrapFailed(other), Panic, "EffectError unwrapFailed failed!");
 * ```
 */
export function unwrapFailed<T>(self: EffectError<T>): T {
	return expectFailed(self, "EffectError unwrapFailed failed!");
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
 * import { type EffectError, ExceptionOccurred, Failed, unwrapFailedOr } from "@sekhmet/effect/effect-error/mini";
 *
 * const error: string = "not found";
 * const exception: unknown = new Error("boom");
 *
 * const held: EffectError<string> = Failed(error);
 * const other: EffectError<string> = ExceptionOccurred(exception);
 *
 * assertEquals(unwrapFailedOr(held, "none"), error);
 * assertEquals(unwrapFailedOr(other, error), error);
 * ```
 */
export function unwrapFailedOr<T>(self: EffectError<T>, fallback: T): T {
	return match(self)({
		Failed: (value) => value,
		ExceptionOccurred: () => fallback,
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
 * import { type EffectError, ExceptionOccurred, Failed, unwrapFailedOrElse } from "@sekhmet/effect/effect-error/mini";
 *
 * const error: string = "not found";
 * const exception: unknown = new Error("boom");
 *
 * const held: EffectError<string> = Failed(error);
 * const other: EffectError<string> = ExceptionOccurred(exception);
 *
 * assertEquals(unwrapFailedOrElse(held, () => ("none")), error);
 * assertEquals(unwrapFailedOrElse(other, () => error), error);
 * ```
 */
export function unwrapFailedOrElse<T>(
	self: EffectError<T>,
	fallback: (other: EffectError<T>) => T,
): T {
	return match(self)({
		Failed: (value) => value,
		ExceptionOccurred: () => fallback(self),
	});
}

/**
 * Returns the thrown exception of `ExceptionOccurred`, or panics with `message` otherwise.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @param message The panic's message if it is not `ExceptionOccurred`
 * @returns The thrown exception
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { type EffectError, ExceptionOccurred, expectExceptionOccurred, Failed } from "@sekhmet/effect/effect-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: EffectError<string> = ExceptionOccurred(exception);
 * const other: EffectError<string> = Failed(error);
 *
 * assertEquals(expectExceptionOccurred(held, "must be ExceptionOccurred"), exception);
 * assertThrows(() => expectExceptionOccurred(other, "must be ExceptionOccurred"), Panic, "must be ExceptionOccurred");
 * ```
 */
export function expectExceptionOccurred<T>(
	self: EffectError<T>,
	message: string,
): unknown {
	assertIsolated(self, "ExceptionOccurred", message);

	return union(self);
}

/**
 * Returns the thrown exception of `ExceptionOccurred`, or panics otherwise. Prefer
 * {@linkcode expectExceptionOccurred}, whose message says why it should be `ExceptionOccurred`.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @returns The thrown exception
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with the message `EffectError unwrapExceptionOccurred failed!`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { type EffectError, ExceptionOccurred, Failed, unwrapExceptionOccurred } from "@sekhmet/effect/effect-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: EffectError<string> = ExceptionOccurred(exception);
 * const other: EffectError<string> = Failed(error);
 *
 * assertEquals(unwrapExceptionOccurred(held), exception);
 * assertThrows(() => unwrapExceptionOccurred(other), Panic, "EffectError unwrapExceptionOccurred failed!");
 * ```
 */
export function unwrapExceptionOccurred<T>(self: EffectError<T>): unknown {
	return expectExceptionOccurred(
		self,
		"EffectError unwrapExceptionOccurred failed!",
	);
}

/**
 * Returns the thrown exception of `ExceptionOccurred`, or `fallback` otherwise.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @param fallback What to return if it is not `ExceptionOccurred`
 * @returns The thrown exception, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type EffectError, ExceptionOccurred, Failed, unwrapExceptionOccurredOr } from "@sekhmet/effect/effect-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: EffectError<string> = ExceptionOccurred(exception);
 * const other: EffectError<string> = Failed(error);
 *
 * assertEquals(unwrapExceptionOccurredOr(held, "none"), exception);
 * assertEquals(unwrapExceptionOccurredOr(other, exception), exception);
 * ```
 */
export function unwrapExceptionOccurredOr<T>(
	self: EffectError<T>,
	fallback: unknown,
): unknown {
	return match(self)({
		Failed: () => fallback,
		ExceptionOccurred: (value) => value,
	});
}

/**
 * Returns the thrown exception of `ExceptionOccurred`, or computes one from the value otherwise.
 *
 * @template T The typed error
 * @param self The value to unwrap
 * @param fallback Computes the result from the value, if it is not `ExceptionOccurred`
 * @returns The thrown exception, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type EffectError, ExceptionOccurred, Failed, unwrapExceptionOccurredOrElse } from "@sekhmet/effect/effect-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: EffectError<string> = ExceptionOccurred(exception);
 * const other: EffectError<string> = Failed(error);
 *
 * assertEquals(unwrapExceptionOccurredOrElse(held, () => ("none")), exception);
 * assertEquals(unwrapExceptionOccurredOrElse(other, () => exception), exception);
 * ```
 */
export function unwrapExceptionOccurredOrElse<T>(
	self: EffectError<T>,
	fallback: (other: EffectError<T>) => unknown,
): unknown {
	return match(self)({
		Failed: () => fallback(self),
		ExceptionOccurred: (value) => value,
	});
}

/**
 * Getting the value out of an option: `unwrap`/`expect` panic on `None`;
 * `unwrapOr` takes a default, and `unwrapOrElse` computes one lazily.
 *
 * @module
 */

import { match, union } from "@/src/core/mini/exit.ts";
import { assertIsolated } from "@/src/core/mini/isolate.ts";
import type { Option } from "./core.ts";

/**
 * Unwraps an Option, yielding the contained value or panicking with a custom message.
 *
 * @param self - The Option to unwrap
 * @param message - Custom panic message to use if the Option is None
 * @returns The contained value
 * @throws {Panic} with the provided message, and an `enum/UnexpectedVariant` issue as its cause, if the Option is None
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { None, Some, expect } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(expect(Some(42), "value should exist"), 42);
 * assertThrows(() => expect(None(), "value should exist"), Panic, "value should exist");
 * ```
 */
export function expect<T>(self: Option<T>, message: string): T {
	assertIsolated(self, "Some", message);

	return union(self);
}

/**
 * Unwraps an Option, yielding the contained value or panicking with a generic message.
 *
 * Use this when you're certain the Option contains a value. For production code,
 * consider using expect() with a descriptive message or unwrapOr() instead.
 *
 * @param self - The Option to unwrap
 * @returns The contained value
 * @throws {Panic} with message "Option unwrap failed!", and an `enum/UnexpectedVariant` issue as its cause, if the Option is None
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { None, Some, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(Some(42)), 42);
 * assertThrows(() => unwrap(None()), Panic, "Option unwrap failed!");
 * ```
 */
export function unwrap<T>(self: Option<T>): T {
	return expect(self, "Option unwrap failed!");
}

/**
 * Returns the contained value if Some, or a default value if None.
 *
 * This is a safe way to extract values from Options without panicking.
 *
 * @param self - The Option to unwrap
 * @param defaultValue - The value to return if self is None
 * @returns The contained value if self is Some, otherwise defaultValue
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { None, Some, unwrapOr } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrapOr(Some(42), 0), 42);
 * assertEquals(unwrapOr(None<number>(), 0), 0);
 * ```
 */
export function unwrapOr<T>(self: Option<T>, defaultValue: T): T {
	return match(self)({
		Some: (value) => value,
		None: () => defaultValue,
	});
}

/**
 * Returns the contained value if Some, or computes a fallback if None.
 *
 * This is like `unwrapOr`, but the fallback is computed lazily: it is called
 * only when self is None.
 *
 * @param self - The Option to unwrap
 * @param fallback - A function that returns the fallback value
 * @returns The contained value if self is Some, otherwise the result of fallback
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { None, Some, unwrapOrElse } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrapOrElse(Some(42), () => 0), 42); // fallback not called
 * assertEquals(unwrapOrElse(None<number>(), () => 0), 0);
 * ```
 */
export function unwrapOrElse<T>(self: Option<T>, fallback: () => T): T {
	return match(self)({
		Some: (value) => value,
		None: fallback,
	});
}

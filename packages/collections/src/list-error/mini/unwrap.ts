/**
 * Getting a variant's payload out of a list error: for `OutOfBounds` and
 * `Full`, `expect…` and `unwrap…` return what it holds and panic otherwise,
 * and `unwrap…Or` and `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type { FullWrite, ListError, OutOfBoundsWrite } from "./core.ts";

/**
 * Returns the out-of-bounds write of `OutOfBounds`, or panics with
 * `message` otherwise.
 *
 * @template T The type of the value handed back
 * @param self The error to unwrap
 * @param message The panic's message if it is not `OutOfBounds`
 * @returns The index, the length and the value
 * @throws {Error} With `message`, if it is `Full`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectOutOfBounds, Full, OutOfBounds } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(expectOutOfBounds(OutOfBounds({ index: 4, len: 1, value: "a" }), "a set failed").index, 4);
 * assertThrows(() => expectOutOfBounds(Full({ len: 2 ** 32 - 1, value: "a" }), "a set failed"), Error, "a set failed");
 * ```
 */
export function expectOutOfBounds<T>(
	self: ListError<T>,
	message: string,
): OutOfBoundsWrite<T> {
	assertIsolated(self, "OutOfBounds", message);

	return union(self);
}

/**
 * Returns the out-of-bounds write of `OutOfBounds`, or panics otherwise.
 * Prefer {@linkcode expectOutOfBounds}, whose message says why it should be
 * `OutOfBounds`.
 *
 * @template T The type of the value handed back
 * @param self The error to unwrap
 * @returns The index, the length and the value
 * @throws {Error} "ListError unwrapOutOfBounds failed!", if it is `Full`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Full, OutOfBounds, unwrapOutOfBounds } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(unwrapOutOfBounds(OutOfBounds({ index: 4, len: 1, value: "a" })).len, 1);
 * assertThrows(() => unwrapOutOfBounds(Full({ len: 2 ** 32 - 1, value: "a" })), Error, "ListError unwrapOutOfBounds failed!");
 * ```
 */
export function unwrapOutOfBounds<T>(self: ListError<T>): OutOfBoundsWrite<T> {
	return expectOutOfBounds(self, "ListError unwrapOutOfBounds failed!");
}

/**
 * Returns the out-of-bounds write of `OutOfBounds`, or `fallback` otherwise.
 *
 * @template T The type of the value handed back
 * @param self The error to unwrap
 * @param fallback The write to return if it is `Full`
 * @returns The out-of-bounds write, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Full, unwrapOutOfBoundsOr } from "@sekhmet/collections/list-error/mini";
 *
 * const fallback = { index: -1, len: 0, value: "?" };
 *
 * assertEquals(unwrapOutOfBoundsOr(Full({ len: 2 ** 32 - 1, value: "a" }), fallback), fallback);
 * ```
 */
export function unwrapOutOfBoundsOr<T>(
	self: ListError<T>,
	fallback: OutOfBoundsWrite<T>,
): OutOfBoundsWrite<T> {
	return match(self)({
		OutOfBounds: (write) => write,
		Full: () => fallback,
	});
}

/**
 * Returns the out-of-bounds write of `OutOfBounds`, or computes one from
 * the `Full` write otherwise.
 *
 * @template T The type of the value handed back
 * @param self The error to unwrap
 * @param fallback Computes the write from the `Full` write
 * @returns The out-of-bounds write, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Full, unwrapOutOfBoundsOrElse } from "@sekhmet/collections/list-error/mini";
 *
 * const write = unwrapOutOfBoundsOrElse(Full({ len: 3, value: "a" }), ({ len, value }) => ({ index: len, len, value }));
 *
 * assertEquals(write, { index: 3, len: 3, value: "a" });
 * ```
 */
export function unwrapOutOfBoundsOrElse<T>(
	self: ListError<T>,
	fallback: (full: FullWrite<T>) => OutOfBoundsWrite<T>,
): OutOfBoundsWrite<T> {
	return match(self)({
		OutOfBounds: (write) => write,
		Full: fallback,
	});
}

/**
 * Returns the full write of `Full`, or panics with `message` otherwise.
 *
 * @template T The type of the value handed back
 * @param self The error to unwrap
 * @param message The panic's message if it is not `Full`
 * @returns The length and the value
 * @throws {Error} With `message`, if it is `OutOfBounds`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectFull, Full, OutOfBounds } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(expectFull(Full({ len: 2 ** 32 - 1, value: "a" }), "a push failed").value, "a");
 * assertThrows(() => expectFull(OutOfBounds({ index: 4, len: 1, value: "a" }), "a push failed"), Error, "a push failed");
 * ```
 */
export function expectFull<T>(
	self: ListError<T>,
	message: string,
): FullWrite<T> {
	assertIsolated(self, "Full", message);

	return union(self);
}

/**
 * Returns the full write of `Full`, or panics otherwise. Prefer
 * {@linkcode expectFull}, whose message says why it should be `Full`.
 *
 * @template T The type of the value handed back
 * @param self The error to unwrap
 * @returns The length and the value
 * @throws {Error} "ListError unwrapFull failed!", if it is `OutOfBounds`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Full, OutOfBounds, unwrapFull } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(unwrapFull(Full({ len: 2 ** 32 - 1, value: "a" })).value, "a");
 * assertThrows(() => unwrapFull(OutOfBounds({ index: 4, len: 1, value: "a" })), Error, "ListError unwrapFull failed!");
 * ```
 */
export function unwrapFull<T>(self: ListError<T>): FullWrite<T> {
	return expectFull(self, "ListError unwrapFull failed!");
}

/**
 * Returns the full write of `Full`, or `fallback` otherwise.
 *
 * @template T The type of the value handed back
 * @param self The error to unwrap
 * @param fallback The write to return if it is `OutOfBounds`
 * @returns The full write, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OutOfBounds, unwrapFullOr } from "@sekhmet/collections/list-error/mini";
 *
 * const fallback = { len: 0, value: "?" };
 *
 * assertEquals(unwrapFullOr(OutOfBounds({ index: 4, len: 1, value: "a" }), fallback), fallback);
 * ```
 */
export function unwrapFullOr<T>(
	self: ListError<T>,
	fallback: FullWrite<T>,
): FullWrite<T> {
	return match(self)({
		OutOfBounds: () => fallback,
		Full: (write) => write,
	});
}

/**
 * Returns the full write of `Full`, or computes one from the out-of-bounds
 * write otherwise.
 *
 * @template T The type of the value handed back
 * @param self The error to unwrap
 * @param fallback Computes the write from the out-of-bounds write
 * @returns The full write, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OutOfBounds, unwrapFullOrElse } from "@sekhmet/collections/list-error/mini";
 *
 * const write = unwrapFullOrElse(OutOfBounds({ index: 4, len: 1, value: "a" }), ({ len, value }) => ({ len, value }));
 *
 * assertEquals(write, { len: 1, value: "a" });
 * ```
 */
export function unwrapFullOrElse<T>(
	self: ListError<T>,
	fallback: (outOfBounds: OutOfBoundsWrite<T>) => FullWrite<T>,
): FullWrite<T> {
	return match(self)({
		OutOfBounds: fallback,
		Full: (write) => write,
	});
}

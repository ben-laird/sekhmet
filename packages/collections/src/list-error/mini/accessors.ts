/**
 * Reading a list error: `rejectedValue`, the value every variant hands
 * back, and `outOfBounds` and `full`, each variant's whole payload as an
 * `Option`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { FullWrite, ListError, OutOfBoundsWrite } from "./core.ts";

/**
 * The value the list did not take, handed back by every variant.
 *
 * @template T The type of the value handed back
 * @param self The error to read
 * @returns The value that was not written
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Full, OutOfBounds, rejectedValue } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(rejectedValue(OutOfBounds({ index: 4, len: 1, value: "a" })), "a");
 * assertEquals(rejectedValue(Full({ len: 2 ** 32 - 1, value: "b" })), "b");
 * ```
 */
export function rejectedValue<T>(self: ListError<T>): T {
	return match(self)({
		OutOfBounds: ({ value }) => value,
		Full: ({ value }) => value,
	});
}

/**
 * The out-of-bounds write, if that is what the error is.
 *
 * @template T The type of the value handed back
 * @param self The error to read
 * @returns `Some` of the index, length and value when `OutOfBounds`,
 *   otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Full, outOfBounds, OutOfBounds } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(unwrap(outOfBounds(OutOfBounds({ index: 4, len: 1, value: "a" }))), { index: 4, len: 1, value: "a" });
 * assertEquals(isNone(outOfBounds(Full({ len: 2 ** 32 - 1, value: "a" }))), true);
 * ```
 */
export function outOfBounds<T>(
	self: ListError<T>,
): Option<OutOfBoundsWrite<T>> {
	return match(self)({
		OutOfBounds: (write) => Some(write),
		Full: () => None(),
	});
}

/**
 * The push onto a full list, if that is what the error is.
 *
 * @template T The type of the value handed back
 * @param self The error to read
 * @returns `Some` of the length and value when `Full`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { full, Full, OutOfBounds } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(unwrap(full(Full({ len: 2 ** 32 - 1, value: "a" }))), { len: 2 ** 32 - 1, value: "a" });
 * assertEquals(isNone(full(OutOfBounds({ index: 4, len: 1, value: "a" }))), true);
 * ```
 */
export function full<T>(self: ListError<T>): Option<FullWrite<T>> {
	return match(self)({
		OutOfBounds: () => None(),
		Full: (write) => Some(write),
	});
}

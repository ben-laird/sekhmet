/**
 * Reading a fiber error as an `Option`: `failed` and `panicked`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { FiberError } from "./core.ts";

/**
 * The typed error, if it is `Failed`: `Some` of it for `Failed`, else `None`.
 *
 * @template T The typed error
 * @param self The value to read
 * @returns `Some(error)` for `Failed`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Cancelled, Failed, failed, type FiberError } from "@sekhmet/effect/fiber-error/mini";
 *
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Failed(error);
 * const other: FiberError<string> = Cancelled();
 *
 * assertEquals(unwrap(failed(held)), error);
 * assertEquals(isNone(failed(other)), true);
 * ```
 */
export function failed<T>(self: FiberError<T>): Option<T> {
	return match(self)({
		Failed: (value) => Some(value),
		Cancelled: () => None<T>(),
		Panicked: () => None<T>(),
	});
}

/**
 * The thrown exception, if it is `Panicked`: `Some` of it for `Panicked`, else `None`.
 *
 * @template T The typed error
 * @param self The value to read
 * @returns `Some(exception)` for `Panicked`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Failed, type FiberError, Panicked, panicked } from "@sekhmet/effect/fiber-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Panicked(exception);
 * const other: FiberError<string> = Failed(error);
 *
 * assertEquals(unwrap(panicked(held)), exception);
 * assertEquals(isNone(panicked(other)), true);
 * ```
 */
export function panicked<T>(self: FiberError<T>): Option<unknown> {
	return match(self)({
		Failed: () => None<unknown>(),
		Cancelled: () => None<unknown>(),
		Panicked: (value) => Some(value),
	});
}

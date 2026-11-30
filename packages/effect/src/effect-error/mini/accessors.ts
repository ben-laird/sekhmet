/**
 * Reading an effect error as an `Option`: `failed` and `exceptionOccurred`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { EffectError } from "./core.ts";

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
 * import { type EffectError, ExceptionOccurred, Failed, failed } from "@sekhmet/effect/effect-error/mini";
 *
 * const error: string = "not found";
 * const exception: unknown = new Error("boom");
 *
 * const held: EffectError<string> = Failed(error);
 * const other: EffectError<string> = ExceptionOccurred(exception);
 *
 * assertEquals(unwrap(failed(held)), error);
 * assertEquals(isNone(failed(other)), true);
 * ```
 */
export function failed<T>(self: EffectError<T>): Option<T> {
	return match(self)({
		Failed: (value) => Some(value),
		ExceptionOccurred: () => None<T>(),
	});
}

/**
 * The thrown exception, if it is `ExceptionOccurred`: `Some` of it for `ExceptionOccurred`, else `None`.
 *
 * @template T The typed error
 * @param self The value to read
 * @returns `Some(exception)` for `ExceptionOccurred`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { type EffectError, ExceptionOccurred, exceptionOccurred, Failed } from "@sekhmet/effect/effect-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: EffectError<string> = ExceptionOccurred(exception);
 * const other: EffectError<string> = Failed(error);
 *
 * assertEquals(unwrap(exceptionOccurred(held)), exception);
 * assertEquals(isNone(exceptionOccurred(other)), true);
 * ```
 */
export function exceptionOccurred<T>(self: EffectError<T>): Option<unknown> {
	return match(self)({
		Failed: () => None<unknown>(),
		ExceptionOccurred: (value) => Some(value),
	});
}

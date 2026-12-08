/**
 * Reading a ParseSyncError as an `Option`: `parseError`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { ParseSyncError } from "./core.ts";

/**
 * The schema's error, if it rejected the input: `Some` of its error for
 * `ParseError`, else `None`.
 *
 * @template E The schema's error
 * @param self The value to read
 * @returns `Some(error)` for `ParseError`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import {
 * 	ParseError,
 * 	parseError,
 * 	type ParseSyncError,
 * 	UnexpectedAsyncParse,
 * } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * const rejected: ParseSyncError<string> = ParseError("odd");
 * const async: ParseSyncError<string> = UnexpectedAsyncParse();
 *
 * assertEquals(unwrap(parseError(rejected)), "odd", "a rejection should give its error");
 * assertEquals(isNone(parseError(async)), true, "an async parse should have no error");
 * ```
 */
export function parseError<E>(self: ParseSyncError<E>): Option<E> {
	return match(self)({
		UnexpectedAsyncParse: () => None<E>(),
		ParseError: (value) => Some(value),
	});
}

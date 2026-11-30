/**
 * Transforming a ParseSyncError: `mapParseError` maps the schema's error.
 *
 * @module
 */

import { isolate, union } from "@sekhmet/enum/core/mini";
import {
	ParseError,
	type ParseSyncError,
	UnexpectedAsyncParse,
} from "./core.ts";

/**
 * Maps the schema's error of a `ParseError` with `mapping`; an
 * `UnexpectedAsyncParse` passes through.
 *
 * @template E The schema's error
 * @template F The mapped error
 * @param self The value to map
 * @param mapping Maps the schema's error
 * @returns The mapped parse sync error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { mapParseError, ParseError, UnexpectedAsyncParse } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * assertEquals(
 * 	mapParseError(ParseError("odd"), (error) => error.length),
 * 	ParseError(3),
 * 	"a rejection should map its error",
 * );
 * assertEquals(
 * 	mapParseError(UnexpectedAsyncParse<string>(), (error) => error.length),
 * 	UnexpectedAsyncParse(),
 * 	"an async parse should pass through",
 * );
 * ```
 */
export function mapParseError<E, F>(
	self: ParseSyncError<E>,
	mapping: (error: E) => F,
): ParseSyncError<F> {
	if (isolate(self, "ParseError")) return ParseError(mapping(union(self)));

	return UnexpectedAsyncParse();
}

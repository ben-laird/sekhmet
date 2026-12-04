/**
 * Getting the schema's error out of a ParseSyncError: for `ParseError`,
 * `expectParseError` and `unwrapParseError` return it and panic otherwise,
 * and `unwrapParseErrorOr` and `unwrapParseErrorOrElse` take a fallback.
 * `UnexpectedAsyncParse` holds nothing, so it has no unwraps.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type { ParseSyncError } from "./core.ts";

/**
 * Returns the error of `ParseError`, or panics with `message` otherwise.
 *
 * @template E The schema's error
 * @param self The value to unwrap
 * @param message The panic's message if it is not `ParseError`
 * @returns The error
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import {
 * 	expectParseError,
 * 	ParseError,
 * 	type ParseSyncError,
 * 	UnexpectedAsyncParse,
 * } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * const rejected: ParseSyncError<string> = ParseError("odd");
 * const async: ParseSyncError<string> = UnexpectedAsyncParse();
 *
 * assertEquals(expectParseError(rejected, "must be rejected"), "odd", "a rejection should give its error");
 * assertThrows(
 * 	() => expectParseError(async, "must be rejected"),
 * 	Panic,
 * 	"must be rejected",
 * 	"an async parse should panic with the message",
 * );
 * ```
 */
export function expectParseError<E>(
	self: ParseSyncError<E>,
	message: string,
): E {
	assertIsolated(self, "ParseError", message);

	return union(self);
}

/**
 * Returns the error of `ParseError`, or panics otherwise. Prefer
 * {@linkcode expectParseError}, whose message says why it should be
 * `ParseError`.
 *
 * @template E The schema's error
 * @param self The value to unwrap
 * @returns The error
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `ParseSyncError unwrapParseError failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import {
 * 	ParseError,
 * 	type ParseSyncError,
 * 	UnexpectedAsyncParse,
 * 	unwrapParseError,
 * } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * const rejected: ParseSyncError<string> = ParseError("odd");
 * const async: ParseSyncError<string> = UnexpectedAsyncParse();
 *
 * assertEquals(unwrapParseError(rejected), "odd", "a rejection should give its error");
 * assertThrows(
 * 	() => unwrapParseError(async),
 * 	Panic,
 * 	"ParseSyncError unwrapParseError failed!",
 * 	"an async parse should panic",
 * );
 * ```
 */
export function unwrapParseError<E>(self: ParseSyncError<E>): E {
	return expectParseError(self, "ParseSyncError unwrapParseError failed!");
}

/**
 * Returns the error of `ParseError`, or `fallback` otherwise.
 *
 * @template E The schema's error
 * @param self The value to unwrap
 * @param fallback The error to return if it is not `ParseError`
 * @returns The error, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import {
 * 	ParseError,
 * 	type ParseSyncError,
 * 	UnexpectedAsyncParse,
 * 	unwrapParseErrorOr,
 * } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * const rejected: ParseSyncError<string> = ParseError("odd");
 * const async: ParseSyncError<string> = UnexpectedAsyncParse();
 *
 * assertEquals(unwrapParseErrorOr(rejected, "async"), "odd", "a rejection should give its error");
 * assertEquals(unwrapParseErrorOr(async, "async"), "async", "an async parse should give the fallback");
 * ```
 */
export function unwrapParseErrorOr<E>(self: ParseSyncError<E>, fallback: E): E {
	return match(self)({
		UnexpectedAsyncParse: () => fallback,
		ParseError: (value) => value,
	});
}

/**
 * Returns the error of `ParseError`, or computes one from the value
 * otherwise.
 *
 * @template E The schema's error
 * @param self The value to unwrap
 * @param fallback Computes the error from the value, if it is not `ParseError`
 * @returns The error, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import {
 * 	type ParseSyncError,
 * 	UnexpectedAsyncParse,
 * 	unwrapParseErrorOrElse,
 * } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * const async: ParseSyncError<string> = UnexpectedAsyncParse();
 *
 * assertEquals(
 * 	unwrapParseErrorOrElse(async, () => "async"),
 * 	"async",
 * 	"an async parse should give the computed fallback",
 * );
 * ```
 */
export function unwrapParseErrorOrElse<E>(
	self: ParseSyncError<E>,
	fallback: (other: ParseSyncError<E>) => E,
): E {
	return match(self)({
		UnexpectedAsyncParse: () => fallback(self),
		ParseError: (value) => value,
	});
}

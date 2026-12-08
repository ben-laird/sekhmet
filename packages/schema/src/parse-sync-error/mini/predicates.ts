/**
 * Testing a parse sync error: `isUnexpectedAsyncParse`, and `isParseError`
 * with an `…And` form that also tests the schema's error.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { ParseSyncError, ParseSyncErrorVariants } from "./core.ts";

/**
 * Checks whether a synchronous parse failed because the schema needed a
 * promise.
 *
 * @template E The schema's error
 * @param self The parse sync error to check
 * @returns Whether it is `UnexpectedAsyncParse`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import {
 * 	isUnexpectedAsyncParse,
 * 	ParseError,
 * 	UnexpectedAsyncParse,
 * } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * assertEquals(isUnexpectedAsyncParse(UnexpectedAsyncParse()), true, "an async parse should be unexpected");
 * assertEquals(isUnexpectedAsyncParse(ParseError("odd")), false, "a rejection should not be");
 * ```
 */
export function isUnexpectedAsyncParse<E>(
	self: ParseSyncError<E>,
): self is Enum<Isolate<ParseSyncErrorVariants<E>, "UnexpectedAsyncParse">> &
	ParseSyncError<never> {
	return isolate(self, "UnexpectedAsyncParse");
}

/**
 * Checks whether the schema rejected the input.
 *
 * Narrows the variant, so the error can be read directly.
 *
 * @template E The schema's error
 * @param self The parse sync error to check
 * @returns Whether it is `ParseError`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import {
 * 	isParseError,
 * 	ParseError,
 * 	UnexpectedAsyncParse,
 * } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * assertEquals(isParseError(ParseError("odd")), true, "a rejection should be a parse error");
 * assertEquals(isParseError(UnexpectedAsyncParse()), false, "an async parse should not be");
 * ```
 */
export function isParseError<E>(
	self: ParseSyncError<E>,
): self is Enum<Isolate<ParseSyncErrorVariants<E>, "ParseError">> &
	ParseSyncError<E> {
	return isolate(self, "ParseError");
}

/**
 * Checks whether the schema rejected the input with an error that
 * satisfies a predicate (which may be a type guard).
 *
 * On a parse sync error already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant and the error type, as the guard below does.
 *
 * @template E The schema's error
 * @param self The parse sync error to check
 * @param predicate Tests the error
 * @returns Whether it is `ParseError` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isParseErrorAnd, ParseError } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * assertEquals(
 * 	isParseErrorAnd(ParseError("odd"), (error) => error === "odd"),
 * 	true,
 * 	"a rejection whose error passes should hold",
 * );
 * ```
 */
export function isParseErrorAnd<E>(
	self: Enum<Isolate<ParseSyncErrorVariants<E>, "ParseError">> &
		ParseSyncError<E>,
	predicate: (error: E) => boolean,
): boolean;
/**
 * Checks whether a parse sync error is `ParseError`, with an error that
 * satisfies a predicate (which may be a type guard), narrowing the variant
 * and the error type when it is: the form for a parse sync error not yet
 * narrowed to `ParseError`.
 *
 * @template E The schema's error
 * @template F The error type a type-guard predicate guards
 * @param self The parse sync error to check
 * @param predicate Tests the error
 * @returns Whether it is `ParseError` and the predicate holds
 */
export function isParseErrorAnd<E, F extends E>(
	self: ParseSyncError<E>,
	predicate: ((error: E) => error is F) | ((error: E) => boolean),
): self is Enum<Isolate<ParseSyncErrorVariants<F>, "ParseError">> &
	ParseSyncError<F>;
export function isParseErrorAnd<E, F extends E>(
	self: ParseSyncError<E>,
	predicate: ((error: E) => error is F) | ((error: E) => boolean),
): boolean {
	return isolateAnd(self, "ParseError", predicate);
}

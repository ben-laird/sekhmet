/**
 * The {@linkcode ParseSyncError} class and its `UnexpectedAsyncParse` and
 * `ParseError` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini/core";

/**
 * The variants of a {@linkcode ParseSyncError}, for type-level work on them.
 *
 * @template E The schema's error
 *
 * @example
 * ```ts
 * import { assertType, type IsExact } from "@std/testing/types";
 * import type { ParseSyncErrorVariants } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * type Variants = ParseSyncErrorVariants<string>;
 * assertType<IsExact<Variants, [kind: "UnexpectedAsyncParse"] | [kind: "ParseError", parseError: string]>>(true);
 * ```
 */
type Variants<E> = Split<{
	/** The schema needed a promise, and a synchronous parse can't wait for one. */
	UnexpectedAsyncParse: [];
	/** The schema rejected the input with this error. */
	ParseError: [parseError: E];
}>;

export type { Variants as ParseSyncErrorVariants };

/**
 * Why `parseSync` gave no output: `ParseError(error)` when the schema
 * rejected the input, or `UnexpectedAsyncParse` when the schema needed a
 * promise, which a synchronous parse can't wait for.
 *
 * A parse sync error is a plain value, so it is covariant in `E`.
 *
 * @template E The schema's error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini/exit";
 * import { ParseError } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * const message = match(ParseError("odd"))({
 * 	UnexpectedAsyncParse: () => "the schema is async",
 * 	ParseError: (error) => `rejected: ${error}`,
 * });
 *
 * assertEquals(message, "rejected: odd", "the arm should read the schema's error");
 * ```
 */
export class ParseSyncError<out E> extends Enum<Variants<E>> {}

/**
 * A synchronous parse of a schema that needed a promise.
 *
 * @template E The schema's error, of the parse sync error it stands in for
 * @returns The `UnexpectedAsyncParse` error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import {
 * 	isUnexpectedAsyncParse,
 * 	UnexpectedAsyncParse,
 * } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * assertEquals(
 * 	isUnexpectedAsyncParse(UnexpectedAsyncParse()),
 * 	true,
 * 	"UnexpectedAsyncParse should build its own kind",
 * );
 * ```
 */
export function UnexpectedAsyncParse<E = never>(): ParseSyncError<E> {
	return new ParseSyncError<E>("UnexpectedAsyncParse");
}

/**
 * A synchronous parse the schema rejected, with its `error`.
 *
 * @template E The schema's error
 * @param error The schema's error
 * @returns The `ParseError` error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isParseError, ParseError } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * assertEquals(isParseError(ParseError("odd")), true, "ParseError should build its own kind");
 * ```
 */
export function ParseError<E>(error: E): ParseSyncError<E> {
	return new ParseSyncError<E>("ParseError", error);
}

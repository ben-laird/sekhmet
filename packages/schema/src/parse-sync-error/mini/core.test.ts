/**
 * How the `ParseSyncError` constructors build why a synchronous parse gave
 * no output: an `UnexpectedAsyncParse` holding nothing, or a `ParseError`
 * holding the schema's error, and how the type widens in its parameter.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import { ParseError, ParseSyncError, UnexpectedAsyncParse } from "./core.ts";

Deno.test("each constructor builds its variant of ParseSyncError", () => {
	/** The schema's own error. */
	const ERROR = "odd";

	// Given: an async parse and a rejection
	const async = UnexpectedAsyncParse();
	const rejected = ParseError(ERROR);

	// When: each is read as an enum

	// Then: each is a ParseSyncError, with its kind and what it holds
	assertInstanceOf(
		async,
		ParseSyncError,
		"UnexpectedAsyncParse should build a ParseSyncError",
	);

	assertInstanceOf(rejected, Enum, "a ParseSyncError should be an Enum");

	assertEquals(
		unionKinds(async),
		"UnexpectedAsyncParse",
		"UnexpectedAsyncParse should build its kind",
	);

	assertEquals(
		[unionKinds(rejected), union(rejected)],
		["ParseError", ERROR],
		"ParseError should build its kind, holding the schema's error",
	);
});

Deno.test("a ParseSyncError is covariant in its error", () => {
	// Given: a parse sync error over a narrow error type
	const narrow: ParseSyncError<"odd"> = ParseError("odd");

	// When: it is widened, and the widening is reversed (never run)
	const wide: ParseSyncError<string> = narrow;
	const misuse = (): void => {
		// @ts-expect-error: narrowing E is rejected
		const _narrowed: ParseSyncError<"odd"> = wide;
	};

	// Then: only the widening type-checks
	assertEquals(
		unionKinds(wide),
		"ParseError",
		"the widened error should keep its kind",
	);

	assert(
		typeof misuse === "function",
		"the rejected narrowing should only be type-checked, never run",
	);
});

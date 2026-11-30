/**
 * How the `ParseSyncError` predicates tell why a synchronous parse gave no
 * output: each holds for its own kind, and `isParseErrorAnd` tests the
 * schema's error too, narrowing it with a type guard.
 */

import { union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	ParseError,
	type ParseSyncError,
	UnexpectedAsyncParse,
} from "./core.ts";
import {
	isParseError,
	isParseErrorAnd,
	isUnexpectedAsyncParse,
} from "./predicates.ts";

Deno.test("isUnexpectedAsyncParse and isParseError hold for their own kind only", () => {
	// Given: an async parse and a rejection
	const async: ParseSyncError<string> = UnexpectedAsyncParse();
	const rejected: ParseSyncError<string> = ParseError("odd");

	// When: each predicate tests both

	// Then: each holds for its own kind
	assertEquals(
		[
			isUnexpectedAsyncParse(async),
			isUnexpectedAsyncParse(rejected),
			isParseError(rejected),
			isParseError(async),
		],
		[true, false, true, false],
		"each predicate should hold for its own kind only",
	);
});

Deno.test("isParseError narrows the variant, so the error reads directly", () => {
	/** The schema's own error. */
	const ERROR = "odd";

	// Given: a rejection
	const error: ParseSyncError<string> = ParseError(ERROR);

	// When: it is narrowed
	assert(isParseError(error), "a rejection should be a parse error");

	// Then: the error reads directly
	const read: string = union(error);

	assertEquals(
		read,
		ERROR,
		"the narrowed error should read the schema's error",
	);
});

Deno.test("isParseErrorAnd tests the error, and may narrow it", async (t) => {
	/** The schema's own error, one of the errors it may fail with. */
	const ERROR = "odd";

	// Given: a rejection over a union of errors
	const error: ParseSyncError<"odd" | "negative"> = ParseError(ERROR);

	// When: it is tested with a type guard and with plain predicates

	// Then: the guard narrows the error type, and the kind must match
	await t.step("a type guard narrows the error", () => {
		const isOdd = (e: string): e is "odd" => e === ERROR;

		assert(
			isParseErrorAnd(error, isOdd),
			"isParseErrorAnd should hold when its type guard holds",
		);
		const odd: "odd" = union(error);

		assertEquals(odd, ERROR, "the narrowed error should read directly");
	});
	await t.step("the wrong kind or a failing predicate never holds", () => {
		assertEquals(
			isParseErrorAnd(error, (e) => e === "negative"),
			false,
			"isParseErrorAnd should not hold when its predicate fails",
		);

		assertEquals(
			isParseErrorAnd(UnexpectedAsyncParse<string>(), () => true),
			false,
			"isParseErrorAnd should not hold for an async parse",
		);
	});
});

Deno.test("isParseErrorAnd on a narrowed error keeps its false branch", () => {
	/** The schema's own error. */
	const ERROR = "odd";

	// Given: an error already narrowed to ParseError
	const error: ParseSyncError<string> = ParseError(ERROR);

	assert(isParseError(error), "a rejection should be a parse error");

	// When: a failing predicate is tested on it
	const negative = isParseErrorAnd(error, (e) => e === "negative");

	// Then: it doesn't hold, and the false branch still holds the rejection
	assertEquals(negative, false, "a predicate that fails should not hold");
	if (!isParseErrorAnd(error, (e) => e === "negative")) {
		assertType<IsExact<typeof error, never>>(false);

		assertEquals(
			union(error),
			ERROR,
			"the false branch should still read the schema's error",
		);
	}
});

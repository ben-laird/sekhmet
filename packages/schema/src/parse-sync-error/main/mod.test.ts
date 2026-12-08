/**
 * The main `ParseSyncError`: a mini one with its predicates, accessor and
 * unwraps as methods, and `fromMini` to view a mini one as main; and the
 * main `Schema`'s `parseSync`, which hands it out.
 */

import * as enumMini from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { Schema } from "../../core/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { ParseError, ParseSyncError, UnexpectedAsyncParse } from "./mod.ts";

Deno.test("main ParseSyncError is a mini one, and fromMini views a mini one", () => {
	// Given: a mini parse sync error, its main view, and a main one
	const miniError = mini.ParseError("odd");
	const view = ParseSyncError.fromMini(miniError);
	const main = UnexpectedAsyncParse();

	// When: each is checked against both classes

	// Then: both are main and mini, and a main one views as itself
	assertInstanceOf(
		view,
		ParseSyncError,
		"fromMini should view a mini parse sync error as a main one",
	);

	assertInstanceOf(
		main,
		mini.ParseSyncError,
		"a main parse sync error should also be a mini one",
	);

	assertStrictEquals(
		ParseSyncError.fromMini(main),
		main,
		"fromMini should return a main parse sync error unchanged",
	);
});

Deno.test("main ParseSyncError methods narrow and read the error", () => {
	/** The schema's own error. */
	const ERROR = "odd";

	// Given: a main rejection
	const error: ParseSyncError<string> = ParseError(ERROR);

	// When: it is tested and read with its methods

	// Then: they hold, and the narrowed error reads directly
	assert(
		error.isParseErrorAnd((cause) => cause === ERROR),
		"isParseErrorAnd should hold for the schema's error",
	);

	assert(
		!error.isUnexpectedAsyncParse(),
		"a rejection should not be an async parse",
	);

	assertEquals(
		error.parseError().unwrap(),
		ERROR,
		"parseError() should give the schema's error as a main Option",
	);
	if (error.isParseError()) {
		assertStrictEquals(
			enumMini.union(error),
			ERROR,
			"the narrowed error should read the schema's error directly",
		);
	}
});

Deno.test("main Schema.parseSync hands out a main ParseSyncError", () => {
	/** What the async schema's parse resolves to. */
	const INPUT = "a";

	// Given: a schema that parses asynchronously
	const panics = definePanicRuntime();
	const later = new Schema({
		parse: (input: string) => Promise.resolve(Ok(input)),
	});

	// When: it is parsed synchronously
	const error = later.parseSync({ input: INPUT, panics }).unwrapErr();

	// Then: the error is the main UnexpectedAsyncParse
	assertInstanceOf(
		error,
		ParseSyncError,
		"parseSync should hand out a main ParseSyncError",
	);

	assertEquals(
		error,
		UnexpectedAsyncParse(),
		"an async schema should fail with UnexpectedAsyncParse",
	);
});

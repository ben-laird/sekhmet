/**
 * How `mapParseError` maps the schema's error of a rejection, and passes an
 * async parse through.
 */

import { union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals } from "@std/assert";
import { ParseError, UnexpectedAsyncParse } from "./core.ts";
import { mapParseError } from "./transform.ts";

Deno.test("mapParseError maps a rejection's error and passes an async parse through", () => {
	/** The schema's own error. */
	const ERROR = "odd";

	// Given: a rejection and an async parse
	const rejected = ParseError(ERROR);
	const async = UnexpectedAsyncParse<string>();

	// When: each is mapped
	const mapped = mapParseError(rejected, (error) => error.length);
	const passed = mapParseError(async, (error) => error.length);

	// Then: the rejection holds the mapped error, and the async parse is as it was
	assertEquals(
		[unionKinds(mapped), union(mapped)],
		["ParseError", ERROR.length],
		"a rejection should hold its mapped error",
	);

	assertEquals(
		unionKinds(passed),
		"UnexpectedAsyncParse",
		"an async parse should pass through",
	);
});

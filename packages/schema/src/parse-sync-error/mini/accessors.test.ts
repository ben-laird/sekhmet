/**
 * How a `ParseSyncError`'s accessor reads what it holds: `error` is `Some`
 * for a rejection, and `None` for an async parse.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import { error } from "./accessors.ts";
import { ParseError, UnexpectedAsyncParse } from "./core.ts";

Deno.test("error is Some for ParseError only", () => {
	/** The schema's own error. */
	const ERROR = "odd";

	// Given: a rejection and an async parse
	const held = ParseError(ERROR);
	const other = UnexpectedAsyncParse<string>();

	// When: each is read for its error
	const some = error(held);
	const none = error(other);

	// Then: only the rejection has it
	assertEquals(unwrap(some), ERROR, "a rejection should give its error");

	assert(isNone(none), "an async parse should have no error");
});

/** How `boolean` accepts booleans, rejects other values, and coerces them by truthiness when asked to. */

import { Err, Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { parseSync } from "@/src/core/mini/schema.ts";
import { InvalidType } from "@/src/issue/mini/core.ts";
import { ParseError } from "@/src/parse-sync-error/mini/core.ts";
import { boolean } from "./boolean.ts";

const panics = definePanicRuntime();

Deno.test("boolean accepts boolean values", () => {
	// Given: a boolean schema
	const schema = boolean();

	// When: parsing a boolean
	const result = parseSync(schema, { input: true, panics });

	// Then: it should succeed
	assertEquals(result, Ok(true), "a boolean should be accepted unchanged");
});

Deno.test("boolean rejects non-boolean values by default", () => {
	/** A string that only spells a boolean. */
	const SPELLED_TRUE = "true";

	// Given: a boolean schema
	const schema = boolean();

	// When: parsing a non-boolean
	const result = parseSync(schema, { input: SPELLED_TRUE, panics });

	// Then: it fails with an InvalidType issue
	assertEquals(
		result,
		Err(ParseError(InvalidType({ input: SPELLED_TRUE, expected: "boolean" }))),
		"without coerce, a string spelling true should fail with an InvalidType issue",
	);
});

Deno.test("boolean coerces non-boolean values when coerce is true", () => {
	// Given: a boolean schema with coerce enabled
	const schema = boolean({ coerce: true });

	// When: parsing a number
	const result = parseSync(schema, { input: 1, panics });

	// Then: it should coerce to boolean
	assertEquals(result, Ok(true), "a truthy number should coerce to true");
});

Deno.test("boolean coerces falsy values to false", () => {
	// Given: a boolean schema with coerce enabled
	const schema = boolean({ coerce: true });

	// When: parsing a falsy value
	const result = parseSync(schema, { input: 0, panics });

	// Then: it should coerce to false
	assertEquals(result, Ok(false), "a falsy number should coerce to false");
});

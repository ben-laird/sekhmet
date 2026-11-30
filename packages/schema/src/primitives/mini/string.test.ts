/**
 * How the `string` schema reads its input: a string passes as it is, any
 * other value fails with an `InvalidType` issue, and `coerce: true` turns
 * other values into strings first.
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { Err } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { parseSync } from "@/src/core/mini/schema.ts";
import { InvalidType } from "@/src/issue/mini/core.ts";
import { ParseError } from "@/src/parse-sync-error/mini/core.ts";
import { string } from "./string.ts";

const panics = definePanicRuntime();

Deno.test("string accepts string values", () => {
	// Given: a string schema
	const schema = string();

	// When: parsing a string
	const result = parseSync(schema, { input: "hello", panics });

	// Then: it should succeed
	assertEquals(
		match(result)({
			Ok: (v) => v,
			Err: () => null,
		}),
		"hello",
		"a string should pass through unchanged",
	);
});

Deno.test("string rejects non-string values by default", () => {
	/** A value that is not a string. */
	const NOT_A_STRING = 123;

	// Given: a string schema
	const schema = string();

	// When: parsing a non-string
	const result = parseSync(schema, { input: NOT_A_STRING, panics });

	// Then: it fails with an InvalidType issue
	assertEquals(
		result,
		Err(ParseError(InvalidType({ input: NOT_A_STRING, expected: "string" }))),
		"a number should fail with an InvalidType issue expecting a string",
	);
});

Deno.test("string coerces non-string values when coerce is true", () => {
	// Given: a string schema with coerce enabled
	const schema = string({ coerce: true });

	// When: parsing a number
	const result = parseSync(schema, { input: 123, panics });

	// Then: it should coerce to string
	assertEquals(
		match(result)({
			Ok: (v) => v,
			Err: () => null,
		}),
		"123",
		"a coercing string schema should turn a number into its string form",
	);
});

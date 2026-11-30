/**
 * How `literal` accepts exactly its one value, compared with SameValueZero,
 * and infers that value's narrow type as its output.
 */

import { Err, Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { InvalidValue } from "@/src/core/mini/issue.ts";
import { type Output, parseSync } from "@/src/core/mini/schema.ts";
import { ParseError } from "@/src/parse-sync-error/mini/core.ts";
import { type Literal, literal } from "./literal.ts";

const panics = definePanicRuntime();

Deno.test("literal accepts exactly its value", () => {
	/** A symbol literal, matched by identity. */
	const ID = Symbol("id");

	const values: Literal[] = ["admin", 42, 7n, true, null, undefined, ID];
	for (const value of values) {
		// Given: a literal schema of one primitive
		const schema = literal(value);

		// When: parsing that same value
		const result = parseSync(schema, { input: value, panics });

		// Then: it is accepted
		assertEquals(
			result,
			Ok(value),
			`a literal of ${String(value)} should accept that value`,
		);
	}
});

Deno.test("literal rejects other values with InvalidValue", () => {
	/** A symbol literal, matched by identity. */
	const ID = Symbol("id");

	// Each input loosely equals its value, or shares its symbol's description.
	const cases: [value: Literal, input: unknown][] = [
		["admin", "Admin"],
		[42, "42"],
		[7n, 7],
		[true, 1],
		[null, undefined],
		[undefined, null],
		[ID, Symbol("id")],
	];
	for (const [value, input] of cases) {
		// Given: a literal schema
		const schema = literal(value);

		// When: parsing a different value, even a loosely equal one
		const result = parseSync(schema, { input, panics });

		// Then: it fails listing the one allowed value
		assertEquals(
			result,
			Err(ParseError(InvalidValue({ input, expected: [value] }))),
			`a literal of ${String(value)} should reject ${String(input)} with an InvalidValue issue listing its value`,
		);
	}
});

Deno.test("literal compares with SameValueZero", () => {
	// Given: literal schemas of NaN and of 0

	// When: parsing NaN and -0

	// Then: NaN matches NaN, and -0 matches 0
	assertEquals(
		parseSync(literal(Number.NaN), { input: Number.NaN, panics }),
		Ok(Number.NaN),
		"a literal of NaN should accept NaN",
	);

	assertEquals(
		parseSync(literal(0), { input: -0, panics }),
		Ok(-0),
		"a literal of 0 should accept -0",
	);
});

Deno.test("literal's output type is the literal's own type", () => {
	// Given: literal schemas of a string and a number
	const admin = literal("admin");
	const answer = literal(42);

	// When: reading their output types

	// Then: they are the narrow literal types
	assertType<IsExact<Output<typeof admin>, "admin">>(true);
	assertType<IsExact<Output<typeof answer>, 42>>(true);
});

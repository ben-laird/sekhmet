/**
 * How `number` accepts finite numbers, admits NaN and ±Infinity only when
 * asked to, honours its bounds, and coerces when `coerce` is set.
 */

import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { matrix } from "@sekhmet/matrix/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	InvalidType,
	type SchemaIssue,
	TooBig,
	TooSmall,
} from "@/src/core/mini/issue.ts";
import {
	type ErrorOf,
	type Input,
	type Output,
	parseSync,
} from "@/src/core/mini/schema.ts";
import {
	ParseError,
	type ParseSyncError,
} from "@/src/parse-sync-error/mini/core.ts";
import { type NumberSchemaOptions, number } from "./number.ts";

const panics = definePanicRuntime();

/** The result `parseSync` gives for a schema failing with `issue`. */
function failed(
	issue: SchemaIssue,
): Result<never, ParseSyncError<SchemaIssue>> {
	return Err(ParseError(issue));
}

Deno.test("number accepts finite numbers, -0 included", () => {
	for (const input of [0, -0, 42, -1.5, Number.MAX_VALUE]) {
		// Given: a default number schema
		const schema = number();

		// When: parsing a finite number
		const result = parseSync(schema, { input, panics });

		// Then: it is accepted unchanged
		assertEquals(
			result,
			Ok(input),
			`the finite number ${input} should be accepted unchanged`,
		);
	}
});

Deno.test("number rejects non-numbers by default", () => {
	for (const input of ["123", null, undefined, true, 1n, {}, []]) {
		// Given: a default number schema
		const schema = number();

		// When: parsing a value of another type
		const result = parseSync(schema, { input, panics });

		// Then: it fails with an InvalidType issue
		assertEquals(
			result,
			failed(InvalidType({ input, expected: "number" })),
			`${String(input)} should fail with an InvalidType issue expecting a number`,
		);
	}
});

for (const { input, nan, infinite } of matrix({
	input: [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
	nan: [false, true],
	infinite: [false, true],
})) {
	Deno.test(`number({ nan: ${nan}, infinite: ${infinite} }) on ${input}`, () => {
		// Given: a number schema with the non-finite options set
		const schema = number({ nan, infinite });

		// When: parsing a non-finite number
		const result = parseSync(schema, { input, panics });

		// Then: it is accepted only when its option allows it
		const allowed = Number.isNaN(input) ? nan : infinite;

		assertEquals(
			result,
			allowed ? Ok(input) : failed(InvalidType({ input, expected: "number" })),
			`${input} should be accepted only when its option allows it, else fail with an InvalidType issue`,
		);
	});
}

Deno.test("number's options don't change its types", () => {
	// Given: a number schema with checks and coercion
	const schema = number({ coerce: true, int: true, min: 0 });

	// When: reading its types

	// Then: it takes anything, gives a number and fails with a SchemaIssue
	assertType<IsExact<Input<typeof schema>, unknown>>(true);
	assertType<IsExact<Output<typeof schema>, number>>(true);
	assertType<IsExact<ErrorOf<typeof schema>, SchemaIssue>>(true);
});

Deno.test("number honours min and max, with each bound's inclusivity", () => {
	/** The inclusive minimum. */
	const MIN = 0;

	/** The exclusive maximum. */
	const MAX = 10;

	/** A value inside the range, between integers. */
	const INSIDE = 9.5;

	/** A value under {@linkcode MIN}. */
	const UNDER = -1;

	// Given: a range [0, 10) and the expected result per input
	const options: NumberSchemaOptions = {
		min: MIN,
		max: { value: MAX, inclusive: false },
	};
	const cases: [number, Result<number, ParseSyncError<SchemaIssue>>][] = [
		[MIN, Ok(MIN)],
		[INSIDE, Ok(INSIDE)],
		[
			UNDER,
			failed(
				TooSmall({
					input: UNDER,
					origin: "number",
					minimum: MIN,
					inclusive: true,
				}),
			),
		],
		[
			MAX,
			failed(
				TooBig({
					input: MAX,
					origin: "number",
					maximum: MAX,
					inclusive: false,
				}),
			),
		],
	];

	for (const [input, expected] of cases) {
		// When: parsing a value against the range
		const result = parseSync(number(options), { input, panics });

		// Then: it is accepted inside the range and rejected outside it
		assertEquals(
			result,
			expected,
			`${input} should be accepted inside [0, 10) and rejected outside it`,
		);
	}
});

Deno.test("number excludes an exclusive minimum and allows an inclusive maximum", () => {
	/** The exclusive minimum. */
	const MIN = 0;

	/** The inclusive maximum. */
	const MAX = 10;

	// Given: a range (0, 10]
	const schema = number({ min: { value: MIN, inclusive: false }, max: MAX });

	// When: parsing each bound
	const atMin = parseSync(schema, { input: MIN, panics });
	const atMax = parseSync(schema, { input: MAX, panics });

	// Then: the exclusive minimum fails and the inclusive maximum passes
	assertEquals(
		atMin,
		failed(
			TooSmall({
				input: MIN,
				origin: "number",
				minimum: MIN,
				inclusive: false,
			}),
		),
		"the exclusive minimum itself should fail with a TooSmall issue",
	);

	assertEquals(atMax, Ok(MAX), "the inclusive maximum itself should pass");
});

Deno.test("number coerces non-numeric values when coerce is true", () => {
	// Given: a number schema with coerce enabled
	const schema = number({ coerce: true });

	// When: parsing a numeric string
	const result = parseSync(schema, { input: "123", panics });

	// Then: it is coerced to a number
	assertEquals(
		result,
		Ok(123),
		"a numeric string should be coerced to its number",
	);
});

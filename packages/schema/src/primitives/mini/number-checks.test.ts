/**
 * How `number`'s checks (`int`, `safe`, `multipleOf`, `min` and `max`)
 * judge a number, in which order they report, and how they treat NaN,
 * ±Infinity and a coerced value.
 */

import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import * as panicIssue from "@sekhmet/issue/issue/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { parseSync, type Schema } from "@/src/core/mini/schema.ts";
import {
	InvalidType,
	NotMultipleOf,
	type SchemaIssue,
	TooBig,
	TooSmall,
} from "@/src/issue/mini/core.ts";
import {
	ParseError,
	type ParseSyncError,
} from "@/src/parse-sync-error/mini/core.ts";
import { number } from "./number.ts";

const panics = definePanicRuntime();

/** What `parseSync` gives for a number schema. */
type Parsed = Result<number, ParseSyncError<SchemaIssue>>;

/** The result `parseSync` gives for a schema failing with `issue`. */
function failed(issue: SchemaIssue): Parsed {
	return Err(ParseError(issue));
}

/**
 * Parses every input with `schema`: each of `accepts` should pass
 * unchanged, and each of `rejects` should fail with its issue. `should`
 * says what holds for the whole set, and each failure names its input.
 */
function assertParses({
	schema,
	accepts = [],
	rejects = [],
	should,
}: {
	schema: Schema<unknown, number, SchemaIssue>;
	accepts?: readonly number[];
	rejects?: readonly [input: unknown, issue: SchemaIssue][];
	should: string;
}): void {
	const cases: [input: unknown, expected: Parsed][] = [
		...accepts.map((input): [unknown, Parsed] => {
			return [input, Ok(input)];
		}),
		...rejects.map(([input, issue]): [unknown, Parsed] => {
			return [input, failed(issue)];
		}),
	];
	for (const [input, expected] of cases) {
		assertEquals(
			parseSync(schema, { input, panics }),
			expected,
			`${should} (input: ${String(input)})`,
		);
	}
}

Deno.test("int accepts integers and rejects fractions", () => {
	/** A number between integers. */
	const FRACTION = 3.5;

	// Given: an integer schema
	const schema = number({ int: true });

	// When: parsing integers and a fraction

	// Then: integers pass and the fraction fails expecting an integer
	assertParses({
		schema,
		accepts: [3, -0, 1e21],
		rejects: [
			[FRACTION, InvalidType({ input: FRACTION, expected: "integer" })],
		],
		should:
			"integers should pass, and a fraction should fail with an InvalidType issue expecting an integer",
	});
});

Deno.test("safe accepts only integers a number represents exactly", () => {
	/** The first integer above the safe range. */
	const ABOVE = Number.MAX_SAFE_INTEGER + 1;

	/** The first integer below the safe range. */
	const BELOW = Number.MIN_SAFE_INTEGER - 1;

	/** A number between integers. */
	const FRACTION = 0.5;

	// Given: a safe-integer schema
	const schema = number({ safe: true });

	// When: parsing values at and beyond the safe range, and a fraction

	// Then: the range's ends pass and everything else fails with its issue
	assertParses({
		schema,
		accepts: [Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER],
		rejects: [
			[
				ABOVE,
				TooBig({
					input: ABOVE,
					origin: "number",
					maximum: Number.MAX_SAFE_INTEGER,
					inclusive: true,
				}),
			],
			[
				BELOW,
				TooSmall({
					input: BELOW,
					origin: "number",
					minimum: Number.MIN_SAFE_INTEGER,
					inclusive: true,
				}),
			],
			[FRACTION, InvalidType({ input: FRACTION, expected: "integer" })],
		],
		should:
			"the safe range's ends should pass, and values beyond it or between integers should fail",
	});
});

Deno.test("multipleOf compares decimals at their written precision", () => {
	/** An integer divisor. */
	const EVEN = 2;

	/** A decimal divisor, which floating point can't represent exactly. */
	const CENT = 0.01;

	/** A value with one more decimal place than {@linkcode CENT}. */
	const SUB_CENT = 19.999;

	// Given: schemas checking multiples of an integer and of a decimal
	const even = number({ multipleOf: EVEN });
	const cents = number({ multipleOf: CENT });

	// When: parsing multiples and non-multiples

	// Then: multiples pass, despite floating point, and others fail
	assertParses({
		schema: even,
		accepts: [4, -6, 0],
		rejects: [
			[3, NotMultipleOf({ input: 3, origin: "number", divisor: EVEN })],
		],
		should:
			"multiples of 2 should pass, and an odd number should fail with a NotMultipleOf issue",
	});

	assertParses({
		schema: cents,
		accepts: [0.3, 19.99],
		rejects: [
			[
				SUB_CENT,
				NotMultipleOf({ input: SUB_CENT, origin: "number", divisor: CENT }),
			],
		],
		should:
			"multiples of 0.01 should pass despite floating point, and a finer value should fail",
	});

	assertParses({
		schema: number({ multipleOf: 0.1 }),
		accepts: [0.3],
		should: "0.3 should be a multiple of 0.1, despite floating point",
	});
});

Deno.test("multipleOf panics on a divisor that is not positive and finite", () => {
	/** The code of the issue multipleOf's panic carries. */
	const INVALID_DIVISOR = "schema/InvalidDivisor";

	/** That issue's message, which names no runtime value. */
	const INVALID_DIVISOR_MESSAGE =
		"multipleOf needs a positive divisor; a number divisor must also be finite.";

	for (const divisor of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
		// Given: an invalid divisor

		// When: building the schema

		// Then: it panics, naming the divisor
		const thrown = assertThrows(
			() => number({ multipleOf: divisor }),
			Panic,
			`got ${divisor}`,
			`a multipleOf of ${divisor} should panic, naming it`,
		);

		assertEquals(
			thrown.name,
			`Panic (${INVALID_DIVISOR})`,
			"the panic's name should be the issue's code",
		);

		// Then: its cause is an issue holding the divisor
		const cause = panicIssue.readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			{
				code: panicIssue.code(cause),
				message: panicIssue.message(cause),
				value: panicIssue.value(cause),
			},
			{
				code: INVALID_DIVISOR,
				message: INVALID_DIVISOR_MESSAGE,
				value: { divisor },
			},
			"the issue should say the divisor is invalid, holding it",
		);
	}
});

Deno.test("multipleOf panics on a hostile divisor without running its code", () => {
	/** How the panic's message describes a divisor that isn't a number. */
	const DESCRIBED = "got [object Object]";

	// Given: a divisor passed past the types, whose conversions throw
	const hostile = {
		valueOf(): never {
			throw new Error("valueOf ran");
		},
		toString(): never {
			throw new Error("toString ran");
		},
	};

	// When: building the schema

	// Then: it panics, describing the divisor by its type
	const thrown = assertThrows(
		// @ts-expect-error: a divisor of the wrong type, as untyped code could pass
		() => number({ multipleOf: hostile }),
		Panic,
		DESCRIBED,
		"a hostile divisor should still give a Panic",
	);

	const cause = panicIssue.readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		panicIssue.value(cause),
		{ divisor: hostile },
		"the issue should hold the hostile divisor",
	);
});

Deno.test("a bare min or max is inclusive", () => {
	/** The bare minimum. */
	const MIN = 0;

	/** The bare maximum. */
	const MAX = 10;

	// Given: schemas bounded inclusively to [0, 10]
	const atLeast = number({ min: MIN });
	const atMost = number({ max: MAX });

	// When: parsing the bounds and values beyond them

	// Then: the bounds pass and the values beyond fail
	assertParses({
		schema: atLeast,
		accepts: [MIN],
		rejects: [
			[
				MIN - 1,
				TooSmall({
					input: MIN - 1,
					origin: "number",
					minimum: MIN,
					inclusive: true,
				}),
			],
		],
		should:
			"a bare minimum should pass itself, and a value under it should fail with a TooSmall issue",
	});

	assertParses({
		schema: atMost,
		accepts: [MAX],
		rejects: [
			[
				MAX + 1,
				TooBig({
					input: MAX + 1,
					origin: "number",
					maximum: MAX,
					inclusive: true,
				}),
			],
		],
		should:
			"a bare maximum should pass itself, and a value over it should fail with a TooBig issue",
	});
});

Deno.test("min and max with inclusive: false reject the bound itself", () => {
	/** The exclusive minimum. */
	const MIN = 0;

	/** The exclusive maximum. */
	const MAX = 10;

	// Given: schemas bounded exclusively to (0, 10)
	const above = number({ min: { value: MIN, inclusive: false } });
	const below = number({ max: { value: MAX, inclusive: false } });

	// When: parsing the bounds and a value inside

	// Then: the bounds fail and the value inside passes
	assertParses({
		schema: above,
		accepts: [0.1],
		rejects: [
			[
				MIN,
				TooSmall({
					input: MIN,
					origin: "number",
					minimum: MIN,
					inclusive: false,
				}),
			],
		],
		should:
			"a value above an exclusive minimum should pass, and the minimum itself should fail",
	});

	assertParses({
		schema: below,
		accepts: [9.9],
		rejects: [
			[
				MAX,
				TooBig({
					input: MAX,
					origin: "number",
					maximum: MAX,
					inclusive: false,
				}),
			],
		],
		should:
			"a value below an exclusive maximum should pass, and the maximum itself should fail",
	});
});

Deno.test("{ value, inclusive: true } is the same as a bare bound", () => {
	/** The minimum, written both ways. */
	const MIN = 0;

	/** The maximum, written both ways. */
	const MAX = 10;

	// Given: the same range written both ways
	const bare = number({ min: MIN, max: MAX });
	const spelled = number({
		min: { value: MIN, inclusive: true },
		max: { value: MAX, inclusive: true },
	});

	for (const input of [MIN - 1, MIN, 5, MAX, MAX + 1]) {
		// When: parsing a value with each

		// Then: both give the same result
		assertEquals(
			parseSync(spelled, { input, panics }),
			parseSync(bare, { input, panics }),
			`a spelled inclusive bound should judge ${input} as the bare bound does`,
		);
	}
});

Deno.test("checks report the first failure in their documented order", () => {
	/** The inclusive minimum. */
	const MIN = 1;

	/** The inclusive maximum. */
	const MAX = 100;

	/** The divisor every value must be a multiple of. */
	const DIVISOR = 2;

	/** A number between integers, also under {@linkcode MIN} and no multiple. */
	const FRACTION = 0.5;

	/** A value under {@linkcode MIN}, though an integer. */
	const UNDER = -1;

	/** A value over {@linkcode MAX}, and no multiple of {@linkcode DIVISOR}. */
	const OVER = 101;

	/** An odd value inside the range. */
	const ODD = 3;

	/** A numeric string, which a non-coercing schema rejects as the wrong type. */
	const SPELLED = "50";

	// Given: a multiple of 2 that is a positive integer up to 100
	const schema = number({ min: MIN, max: MAX, int: true, multipleOf: DIVISOR });

	// When: parsing a valid value, a non-number and values failing several checks

	// Then: int comes before min and max, which come before multipleOf
	assertEquals(
		parseSync(schema, { input: 50, panics }),
		Ok(50),
		"a value meeting every check should pass",
	);

	assertParses({
		schema,
		rejects: [
			[SPELLED, InvalidType({ input: SPELLED, expected: "number" })],
			[Number.NaN, InvalidType({ input: Number.NaN, expected: "number" })],
			[FRACTION, InvalidType({ input: FRACTION, expected: "integer" })],
			[
				UNDER,
				TooSmall({
					input: UNDER,
					origin: "number",
					minimum: MIN,
					inclusive: true,
				}),
			],
			[
				OVER,
				TooBig({
					input: OVER,
					origin: "number",
					maximum: MAX,
					inclusive: true,
				}),
			],
			[ODD, NotMultipleOf({ input: ODD, origin: "number", divisor: DIVISOR })],
		],
		should:
			"each value should fail with the first check it breaks: type, then int, then min and max, then multipleOf",
	});
});

Deno.test("an allowed NaN is accepted without any other check", () => {
	for (const options of [
		{ min: 0 },
		{ max: 0 },
		{ int: true },
		{ safe: true },
		{ multipleOf: 2 },
		{ min: 0, max: 1, int: true, safe: true, multipleOf: 2 },
	]) {
		// Given: a schema allowing NaN, with a check NaN can't meet
		const schema = number({ nan: true, ...options });

		// When: parsing NaN
		const result = parseSync(schema, { input: Number.NaN, panics });

		// Then: allowed means accepted, so NaN passes
		assertEquals(
			result,
			Ok(Number.NaN),
			`an allowed NaN should pass, whatever the checks (${JSON.stringify(options)})`,
		);
	}
});

Deno.test("an allowed ±Infinity meets min and max, but no other check", async (t) => {
	await t.step("min and max compare it", () => {
		/** The minimum of the schema bounded below. */
		const MIN = 0;

		/** The maximum of the schema bounded above. */
		const MAX = 10;

		/** Positive infinity. */
		const INF = Number.POSITIVE_INFINITY;

		/** Negative infinity. */
		const NEG_INF = Number.NEGATIVE_INFINITY;

		// Given: schemas allowing ±Infinity, bounded below and above
		const atLeast = number({ infinite: true, min: MIN });
		const atMost = number({ infinite: true, max: MAX });

		// When: parsing each infinity against each bound

		// Then: Infinity passes min and fails max, -Infinity the reverse
		assertParses({
			schema: atLeast,
			accepts: [INF],
			rejects: [
				[
					NEG_INF,
					TooSmall({
						input: NEG_INF,
						origin: "number",
						minimum: MIN,
						inclusive: true,
					}),
				],
			],
			should:
				"Infinity should meet a minimum, and -Infinity should fail it with a TooSmall issue",
		});

		assertParses({
			schema: atMost,
			accepts: [NEG_INF],
			rejects: [
				[
					INF,
					TooBig({
						input: INF,
						origin: "number",
						maximum: MAX,
						inclusive: true,
					}),
				],
			],
			should:
				"-Infinity should meet a maximum, and Infinity should fail it with a TooBig issue",
		});
	});

	await t.step("int, safe and multipleOf are skipped", () => {
		for (const options of [{ int: true }, { safe: true }, { multipleOf: 2 }]) {
			// Given: a schema allowing ±Infinity, with an integer-only check
			const schema = number({ infinite: true, ...options });

			// When: parsing both infinities

			// Then: they pass, since the check means nothing for them
			assertParses({
				schema,
				accepts: [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
				should: `an allowed infinity should skip the ${JSON.stringify(options)} check`,
			});
		}
	});
});

Deno.test("without nan or infinite, NaN and ±Infinity fail before any check", () => {
	// Given: a schema with every check but neither nan nor infinite
	const schema = number({ min: 0, int: true, multipleOf: 2 });

	// When: parsing NaN and the infinities

	// Then: each fails as the wrong type, not a failed check
	assertParses({
		schema,
		rejects: [
			[Number.NaN, InvalidType({ input: Number.NaN, expected: "number" })],
			[
				Number.POSITIVE_INFINITY,
				InvalidType({ input: Number.POSITIVE_INFINITY, expected: "number" }),
			],
		],
		should:
			"a disallowed non-finite number should fail with an InvalidType issue, before any check",
	});
});

Deno.test("allowing NaN or ±Infinity leaves finite numbers fully checked", () => {
	/** The inclusive minimum. */
	const MIN = 0;

	/** A number between integers. */
	const FRACTION = 1.5;

	/** A value under {@linkcode MIN}. */
	const UNDER = -1;

	// Given: a schema allowing both, with every check
	const schema = number({ nan: true, infinite: true, int: true, min: MIN });

	// When: parsing finite values failing a check

	// Then: the checks still apply to them
	assertParses({
		schema,
		accepts: [2],
		rejects: [
			[FRACTION, InvalidType({ input: FRACTION, expected: "integer" })],
			[
				UNDER,
				TooSmall({
					input: UNDER,
					origin: "number",
					minimum: MIN,
					inclusive: true,
				}),
			],
		],
		should:
			"finite numbers should still meet every check when NaN and ±Infinity are allowed",
	});
});

Deno.test("checks run on the coerced number", () => {
	/** The inclusive minimum. */
	const MIN = 3;

	// Given: a coercing number schema checked to be at least 3
	const schema = number({ coerce: true, min: MIN });

	// When: parsing a numeric string whose number is too small
	const result = parseSync(schema, { input: " 2 ", panics });

	// Then: the check reports the converted value
	assertEquals(
		result,
		failed(
			TooSmall({ input: 2, origin: "number", minimum: MIN, inclusive: true }),
		),
		"a coerced number under the minimum should fail with a TooSmall issue on the number, not the string",
	);
});

/**
 * How `bigint` accepts bigints, rejects every other value, and checks its
 * bounds before divisibility.
 */

import { Err, Ok } from "@sekhmet/enum/result/mini";
import * as panicIssue from "@sekhmet/issue/issue/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { parseSync } from "@/src/core/mini/schema.ts";
import {
	InvalidType,
	NotMultipleOf,
	TooBig,
	TooSmall,
} from "@/src/issue/mini/core.ts";
import { ParseError } from "@/src/parse-sync-error/mini/core.ts";
import { bigint } from "./bigint.ts";

const panics = definePanicRuntime();

Deno.test("bigint's min and max bound it, with each bound's inclusivity", () => {
	/** The exclusive minimum. */
	const MIN = 0n;

	/** The inclusive maximum, beyond any 64-bit integer. */
	const MAX = 2n ** 64n;

	// Given: bigints in (0n, 2^64]
	const schema = bigint({ min: { value: MIN, inclusive: false }, max: MAX });

	// When: parsing the bounds and values beyond them

	// Then: the inclusive maximum passes and the rest fail with their issue
	assertEquals(
		parseSync(schema, { input: MIN + 1n, panics }),
		Ok(MIN + 1n),
		"the smallest bigint above the exclusive minimum should pass",
	);

	assertEquals(
		parseSync(schema, { input: MAX, panics }),
		Ok(MAX),
		"the inclusive maximum itself should pass",
	);

	assertEquals(
		parseSync(schema, { input: MIN, panics }),
		Err(
			ParseError(
				TooSmall({
					input: MIN,
					origin: "bigint",
					minimum: MIN,
					inclusive: false,
				}),
			),
		),
		"the exclusive minimum itself should fail with a TooSmall issue",
	);

	assertEquals(
		parseSync(schema, { input: MAX + 1n, panics }),
		Err(
			ParseError(
				TooBig({
					input: MAX + 1n,
					origin: "bigint",
					maximum: MAX,
					inclusive: true,
				}),
			),
		),
		"a bigint above the maximum should fail with a TooBig issue",
	);
});

Deno.test("bigint's multipleOf checks divisibility, after the bounds", () => {
	/** The inclusive minimum. */
	const MIN = 0n;

	/** The divisor every value must be a multiple of. */
	const DIVISOR = 3n;

	/** A value under {@linkcode MIN} that is no multiple of {@linkcode DIVISOR}. */
	const UNDER_AND_INDIVISIBLE = -1n;

	// Given: a non-negative multiple of 3
	const schema = bigint({ min: MIN, multipleOf: DIVISOR });

	// When: parsing a multiple, a non-multiple and a value failing both checks

	// Then: the multiple passes, and the bound is reported before divisibility
	assertEquals(
		parseSync(schema, { input: 9n, panics }),
		Ok(9n),
		"a multiple of the divisor should pass",
	);

	assertEquals(
		parseSync(schema, { input: 10n, panics }),
		Err(
			ParseError(
				NotMultipleOf({ input: 10n, origin: "bigint", divisor: DIVISOR }),
			),
		),
		"a non-multiple should fail with a NotMultipleOf issue",
	);

	assertEquals(
		parseSync(schema, { input: UNDER_AND_INDIVISIBLE, panics }),
		Err(
			ParseError(
				TooSmall({
					input: UNDER_AND_INDIVISIBLE,
					origin: "bigint",
					minimum: MIN,
					inclusive: true,
				}),
			),
		),
		"a value failing both checks should report the bound's TooSmall first",
	);
});

Deno.test("bigint's multipleOf panics on a divisor that is not positive", () => {
	/** The code of the issue multipleOf's panic carries. */
	const INVALID_DIVISOR = "schema/InvalidDivisor";

	/** That issue's message, which names no runtime value. */
	const INVALID_DIVISOR_MESSAGE =
		"multipleOf needs a positive divisor; a number divisor must also be finite.";

	for (const divisor of [0n, -2n]) {
		// Given: an invalid divisor

		// When: building the schema

		// Then: it panics, naming the divisor
		const thrown = assertThrows(
			() => bigint({ multipleOf: divisor }),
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

Deno.test("bigint's multipleOf panics on a hostile divisor without running its code", () => {
	/** How the panic's message describes a divisor that isn't a bigint. */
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
		() => bigint({ multipleOf: hostile }),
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

Deno.test("bigint accepts bigints", () => {
	for (const input of [0n, -1n, 2n ** 64n]) {
		// Given: a bigint schema
		const schema = bigint();

		// When: parsing a bigint
		const result = parseSync(schema, { input, panics });

		// Then: it is accepted unchanged
		assertEquals(result, Ok(input), `${input}n should be accepted unchanged`);
	}
});

Deno.test("bigint rejects every other value with InvalidType", () => {
	for (const input of [1, "1", null, undefined, true]) {
		// Given: a bigint schema
		const schema = bigint();

		// When: parsing a value of another type
		const result = parseSync(schema, { input, panics });

		// Then: it fails expecting bigint
		assertEquals(
			result,
			Err(ParseError(InvalidType({ input, expected: "bigint" }))),
			`bigint should reject ${String(input)} with an InvalidType issue expecting bigint`,
		);
	}
});

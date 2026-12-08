/**
 * How `enumOf` parses: it accepts exactly the literals it lists, by
 * identity, rejects anything else with an `InvalidValue` listing them, and
 * infers their union.
 */

import { unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { resume } from "@sekhmet/panic/outcome/mini";
import { wait } from "@sekhmet/vow/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { type Output, parse, parseSync } from "@/src/core/mini/schema.ts";
import { InvalidValue } from "@/src/issue/mini/core.ts";
import { enumOf } from "./enum-of.ts";

/** The panic runtime every parse in this file runs under. */
const panics = definePanicRuntime();

Deno.test("enumOf accepts exactly its values", async (t) => {
	/** One literal of every kind an enum can list, `NaN` included. */
	const VALUES = ["red", 1, 2n, true, null, undefined, Number.NaN] as const;

	// Given: an enum of mixed literals
	const literal = enumOf(VALUES);

	for (const value of VALUES) {
		await t.step(`accepts ${String(value)}`, () => {
			// When: parsing one of its values

			// Then: it is accepted unchanged
			assertEquals(
				unwrap(parseSync(literal, { input: value, panics })),
				value,
				"each listed value should parse to itself",
			);
		});
	}
});

Deno.test("enumOf rejects anything else with InvalidValue listing its values", async () => {
	/** The colors the enum lists. */
	const COLORS = ["red", "green"] as const;

	/** A string the enum doesn't list. */
	const BLUE = "blue";

	// Given: an enum of colors
	const color = enumOf(COLORS);

	// When: parsing another string and a look-alike
	const blue = unwrapErr(
		resume(await wait(parse(color, { input: BLUE, panics }))),
	);
	const boxed = unwrapErr(
		resume(await wait(parse(color, { input: new String("red"), panics }))),
	);

	// Then: both fail with InvalidValue listing the allowed values
	assertEquals(
		blue,
		InvalidValue({ input: BLUE, expected: COLORS }),
		"a string the enum doesn't list should fail with InvalidValue listing its values",
	);

	assertEquals(
		boxed,
		InvalidValue({ input: new String("red"), expected: COLORS }),
		"a boxed string should fail like any other value, since values match by identity",
	);
});

Deno.test("enumOf infers the union of its values", () => {
	// Given: an enum of colors
	const color = enumOf(["red", "green"]);

	// When: reading its output type

	// Then: it is the union of the literals
	assertType<IsExact<Output<typeof color>, "red" | "green">>(true);
});

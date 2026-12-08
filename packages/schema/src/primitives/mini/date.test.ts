/**
 * How `date` accepts valid `Date` instances as they are, rejects an Invalid
 * Date and anything that only describes a date, and bounds dates by time.
 */

import { Err, Ok, unwrap } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { parseSync } from "@/src/core/mini/schema.ts";
import { InvalidType, TooBig, TooSmall } from "@/src/issue/mini/core.ts";
import { formatIssue } from "@/src/issue/mini/format.ts";
import { ParseError } from "@/src/parse-sync-error/mini/core.ts";
import { date } from "./date.ts";

const panics = definePanicRuntime();

Deno.test("date accepts a valid Date and returns the same instance", () => {
	// Given: a date schema and a valid Date
	const input = new Date("2026-11-16T00:00:00Z");

	// When: parsing it
	const result = parseSync(date(), { input, panics });

	// Then: it is accepted, not copied
	assertEquals(result, Ok(input), "a valid Date should be accepted");

	assertStrictEquals(
		unwrap(result),
		input,
		"the accepted Date should be the input instance, not a copy",
	);
});

Deno.test("date rejects an Invalid Date, naming it as received", () => {
	/** How an Invalid Date's issue reads. */
	const INVALID_DATE_MESSAGE = "Expected date, received invalid date";

	// Given: a Date whose time is NaN
	const input = new Date(Number.NaN);

	// When: parsing it
	const result = parseSync(date(), { input, panics });

	// Then: it fails with InvalidType, received "invalid date"
	const issue = InvalidType({ input, expected: "date" });

	assertEquals(
		result,
		Err(ParseError(issue)),
		"an Invalid Date should fail with an InvalidType issue expecting a date",
	);

	assertEquals(
		formatIssue(issue),
		INVALID_DATE_MESSAGE,
		"the issue should name an Invalid Date as received, not a date",
	);
});

Deno.test("date does not coerce strings or timestamps", () => {
	for (const input of ["2026-11-16", 0, null, undefined, {}]) {
		// Given: a value that only describes a date

		// When: parsing it
		const result = parseSync(date(), { input, panics });

		// Then: it fails with InvalidType
		assertEquals(
			result,
			Err(ParseError(InvalidType({ input, expected: "date" }))),
			`date should reject ${String(input)} with an InvalidType issue, not coerce it`,
		);
	}
});

Deno.test("date's min and max compare times, with each bound's inclusivity", () => {
	/** The inclusive minimum. */
	const START = new Date("2000-01-01T00:00:00Z");

	/** The exclusive maximum. */
	const END = new Date("2100-01-01T00:00:00Z");

	/** A second before {@linkcode START}. */
	const BEFORE = new Date("1999-12-31T23:59:59Z");

	// Given: dates in [2000-01-01, 2100-01-01)
	const schema = date({ min: START, max: { value: END, inclusive: false } });

	// When: parsing the bounds, a copy of the start, and a date before it

	// Then: the inclusive start passes, by time, and the exclusive end fails
	assertEquals(
		parseSync(schema, { input: new Date(START.getTime()), panics }),
		Ok(new Date(START)),
		"a copy of the inclusive minimum should pass, since bounds compare times",
	);

	assertEquals(
		parseSync(schema, { input: BEFORE, panics }),
		Err(
			ParseError(
				TooSmall({
					input: BEFORE,
					origin: "date",
					minimum: START,
					inclusive: true,
				}),
			),
		),
		"a date before the minimum should fail with a TooSmall issue",
	);

	assertEquals(
		parseSync(schema, { input: END, panics }),
		Err(
			ParseError(
				TooBig({ input: END, origin: "date", maximum: END, inclusive: false }),
			),
		),
		"the exclusive maximum itself should fail with a TooBig issue",
	);
});

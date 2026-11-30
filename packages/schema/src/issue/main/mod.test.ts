/**
 * The main `SchemaIssue`: a mini issue with its predicates, accessors and
 * unwraps as methods, and `fromMini` to view a mini one as main.
 */

import { None, Some } from "@sekhmet/enum/option";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Custom, SchemaIssue, TooSmall } from "./mod.ts";

/** The value the issues rejected. */
const INPUT = "ab";

Deno.test("main SchemaIssue is a mini one, and fromMini views a mini one", () => {
	// Given: a mini issue, its main view, and a main issue
	const miniIssue = mini.Custom({ input: INPUT, message: "no" });
	const view = SchemaIssue.fromMini(miniIssue);
	const main = Custom({ input: INPUT, message: "no" });

	// When: each is checked against both classes

	// Then: both are main and mini, and a main issue views as itself
	assertInstanceOf(
		view,
		SchemaIssue,
		"fromMini should view a mini issue as main",
	);

	assertInstanceOf(
		main,
		mini.SchemaIssue,
		"a main issue should also be a mini one",
	);

	assertStrictEquals(
		SchemaIssue.fromMini(main),
		main,
		"fromMini should return a main issue unchanged",
	);
});

Deno.test("main SchemaIssue reads its details with methods", () => {
	/** The minimum the input fell below. */
	const MINIMUM = 3;

	// Given: a main TooSmall issue
	const issue = TooSmall({
		input: INPUT,
		origin: "string",
		minimum: MINIMUM,
		inclusive: true,
	});

	// When: it is tested and read with its methods

	// Then: its own kind's methods read its details, and another kind's don't
	assert(
		issue.isTooSmallAnd(({ minimum }) => minimum === MINIMUM),
		"isTooSmallAnd should hold for its minimum",
	);

	assertEquals(issue.input(), INPUT, "input should read the rejected value");

	assertEquals(
		issue.tooSmallDetails(),
		Some({ input: INPUT, origin: "string", minimum: MINIMUM, inclusive: true }),
		"tooSmallDetails should be a main Some of its details",
	);

	assertEquals(
		issue.customDetails(),
		None(),
		"another kind's accessor should be a main None",
	);
});

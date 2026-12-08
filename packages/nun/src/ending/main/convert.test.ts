/**
 * Converting an end to main: an `Ending` becomes the main one, a `Result`
 * the main one with its `Ok` converted in turn, and anything else stays.
 */

import { Result } from "@sekhmet/enum/result";
import * as result from "@sekhmet/enum/result/mini";
import { Outcome } from "@sekhmet/panic/outcome";
import * as outcome from "@sekhmet/panic/outcome/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import * as mini from "../mini/mod.ts";
import { toMainEnd, toMainOutcome } from "./convert.ts";
import { Ending } from "./mod.ts";

/** An end that isn't nun's own. */
const FOREIGN_END = 3;

Deno.test("toMainEnd converts an Ending, a Result of one, and leaves the rest", () => {
	// Given: a mini Ending, a mini Result of one, and a foreign end
	const ending = mini.Closed({ by: "sender" });
	const failed = result.Ok<mini.Ending, string>(mini.Done());

	// When: each is converted
	const mainEnding = toMainEnd(ending);
	const mainResult = toMainEnd(failed);

	// Then: nun's own values are main, through the Result too
	assertInstanceOf(mainEnding, Ending, "an Ending should become main");

	assertInstanceOf(mainResult, Result, "a Result should become main");

	assertInstanceOf(
		mainResult.unwrap(),
		Ending,
		"a Result's Ending should become main too",
	);

	assertEquals(
		toMainEnd(FOREIGN_END),
		FOREIGN_END,
		"a foreign end should stay as it is",
	);
});

Deno.test("toMainOutcome converts the outcome and its end, and keeps a panic", () => {
	// Given: a clean end and a panic
	const clean = outcome.Ok(mini.Done());
	const bug = outcome.Panicked<mini.Ending>("bug");

	// When: both are converted
	const mainClean = toMainOutcome(clean);
	const mainBug = toMainOutcome(bug);

	// Then: both are main Outcomes, the end main, the payload kept
	assertInstanceOf(mainClean, Outcome, "the outcome should become main");

	assertEquals(mainClean.unwrap().isDone(), true, "the end should be main");

	assertEquals(mainBug.unwrapPanicked(), "bug", "the payload should be kept");
});

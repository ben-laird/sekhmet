/**
 * How the `Phase` predicates tell a phase's kind: each holds for
 * its own kind, narrows the phase to what it holds, and its `…And` form
 * tests that value too.
 */

import { union } from "@sekhmet/enum/core/mini";
import { isOk, Ok } from "@sekhmet/enum/result/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Alive, Ended, Ending, type Phase } from "./core.ts";
import {
	isAlive,
	isAliveAnd,
	isEnded,
	isEndedAnd,
	isEnding,
	isEndingAnd,
} from "./predicates.ts";

/** One phase of each kind, in order. */
const phases: Phase<number, string>[] = [
	Alive(5432),
	Ending("shutdown"),
	Ended(Ok("done")),
];

Deno.test("each predicate holds for its own kind only", () => {
	// Given: one phase of each kind

	// When: each predicate tests every phase
	const table = [isAlive, isEnding, isEnded].map((is) => {
		return phases.map((each) => is(each));
	});

	// Then: each holds on the diagonal alone
	assertEquals(
		table,
		[
			[true, false, false],
			[false, true, false],
			[false, false, true],
		],
		"isAlive, isEnding and isEnded should each hold for their own kind only",
	);
});

Deno.test("a predicate narrows the phase to what it holds", () => {
	/** The value the lifetime holds: the port it serves on. */
	const PORT = 5432;

	// Given: an Alive phase, typed as any phase
	const value: Phase<number, string> = Alive(PORT);

	// When: it is narrowed
	assert(isAlive(value), "an Alive phase should be Alive");

	// Then: the value it holds reads directly
	assertEquals(
		union(value),
		PORT,
		"the narrowed phase should read as the value it holds",
	);
});

Deno.test("each …And predicate tests the value too", () => {
	// Given: phases of each kind that holds a value

	// When: each is tested with a predicate that holds, one that doesn't, and
	// on another kind
	const results = [
		isAliveAnd(Alive(5432), (value) => value === 5432),
		isAliveAnd(Alive(5432), () => false),
		isAliveAnd(Ending("shutdown"), () => true),
		isEndingAnd(Ending("shutdown"), (cause) => cause === "shutdown"),
		isEndingAnd(Ending("shutdown"), () => false),
		isEndingAnd(Ended(Ok("done")), () => true),
		isEndedAnd(Ended(Ok("done")), (report) => isOk(report)),
		isEndedAnd(Ended(Ok("done")), () => false),
		isEndedAnd(Alive(5432), () => true),
	];

	// Then: only the right kind with a holding predicate passes
	assertEquals(
		results,
		[true, false, false, true, false, false, true, false, false],
		"an …And predicate should hold only for its kind with a predicate that holds",
	);
});

Deno.test("an …And test on a narrowed phase keeps its false branch", () => {
	/** The value the lifetime holds: the port it serves on. */
	const PORT = 5432;

	// Given: a phase already narrowed to Alive
	const value: Phase<number, string> = Alive(PORT);

	assert(isAlive(value), "an Alive phase should be Alive");

	// When: a failing predicate is tested on it
	const held = isAliveAnd(value, () => false);

	// Then: it doesn't hold, and the false branch still holds the Alive phase
	assertEquals(held, false, "a predicate that fails should not hold");
	if (!isAliveAnd(value, () => false)) {
		assertType<IsExact<typeof value, never>>(false);

		assertEquals(
			union(value),
			PORT,
			"the false branch should still read the Alive phase",
		);
	}
});

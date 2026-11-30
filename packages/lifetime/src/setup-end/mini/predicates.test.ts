/**
 * How the `SetupEnd` predicates tell a setup end's kind: each holds for
 * its own kind, narrows the setup end to what it holds, and its `…And` form
 * tests that value too.
 */

import { union } from "@sekhmet/enum/core/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Ended, InitPanicked, type SetupEnd } from "./core.ts";
import {
	isEnded,
	isEndedAnd,
	isInitPanicked,
	isInitPanickedAnd,
} from "./predicates.ts";

/**
 * The panic `init` panicked with, made per test: a `Panic` draws a random
 * id, which workerd forbids at module scope.
 */
function handshakeFailure(): Panic<unknown> {
	return new Panic({ message: "handshake failed", cause: null });
}

/** One setup end of each kind, in order: `Ended`, then `InitPanicked`. */
function oneOfEachKind(): SetupEnd<string>[] {
	return [Ended("done"), InitPanicked(handshakeFailure())];
}

Deno.test("each predicate holds for its own kind only", () => {
	// Given: one setup end of each kind
	const setupEnds = oneOfEachKind();

	// When: each predicate tests every setup end
	const table = [isEnded, isInitPanicked].map((is) => {
		return setupEnds.map((each) => is(each));
	});

	// Then: each holds on the diagonal alone
	assertEquals(
		table,
		[
			[true, false],
			[false, true],
		],
		"isEnded and isInitPanicked should each hold for their own kind only",
	);
});

Deno.test("a predicate narrows the setup end to what it holds", () => {
	/** The cause the resource's lifetime ended with. */
	const CAUSE = "done";

	// Given: an Ended setup end, typed as any setup end
	const value: SetupEnd<string> = Ended(CAUSE);

	// When: it is narrowed
	assert(isEnded(value), "an Ended setup end should be Ended");

	// Then: the cause the resource's lifetime ended with reads directly
	assertEquals(
		union(value),
		CAUSE,
		"the narrowed setup end should read as the cause the resource's lifetime ended with",
	);
});

Deno.test("each …And predicate tests the value too", () => {
	/** The panic `init` panicked with. */
	const FAILURE = handshakeFailure();

	// Given: setup ends of each kind that holds a value

	// When: each is tested with a predicate that holds, one that doesn't, and
	// on another kind
	const results = [
		isEndedAnd(Ended("done"), (cause) => cause === "done"),
		isEndedAnd(Ended("done"), () => false),
		isEndedAnd(InitPanicked(FAILURE), () => true),
		isInitPanickedAnd(InitPanicked(FAILURE), (panic) => panic === FAILURE),
		isInitPanickedAnd(InitPanicked(FAILURE), () => false),
		isInitPanickedAnd(Ended("done"), () => true),
	];

	// Then: only the right kind with a holding predicate passes
	assertEquals(
		results,
		[true, false, false, true, false, false],
		"an …And predicate should hold only for its kind with a predicate that holds",
	);
});

Deno.test("an …And test on a narrowed setup end keeps its false branch", () => {
	/** The cause the resource's lifetime ended with. */
	const CAUSE = "done";

	// Given: a setup end already narrowed to Ended
	const value: SetupEnd<string> = Ended(CAUSE);

	assert(isEnded(value), "an Ended setup end should be Ended");

	// When: a failing predicate is tested on it
	const held = isEndedAnd(value, () => false);

	// Then: it doesn't hold, and the false branch still holds the Ended setup end
	assertEquals(held, false, "a predicate that fails should not hold");
	if (!isEndedAnd(value, () => false)) {
		assertType<IsExact<typeof value, never>>(false);

		assertEquals(
			union(value),
			CAUSE,
			"the false branch should still read the Ended setup end",
		);
	}
});

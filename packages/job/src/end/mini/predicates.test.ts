import { union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals } from "@std/assert";
import {
	Blocked,
	Cancelled,
	Failed,
	type JobEnd,
	Skipped,
	Succeeded,
} from "./core.ts";
import {
	isBlocked,
	isCancelled,
	isFailed,
	isFailing,
	isHealthy,
	isPassing,
	isSkipped,
	isSucceeded,
	isSucceededAnd,
	isUnhealthy,
} from "./predicates.ts";

const EVERY_VARIANT: readonly JobEnd<number>[] = [
	Succeeded(1),
	Failed(new Error("boom")),
	Skipped(),
	Blocked(["build"]),
	Cancelled(),
];

Deno.test("exactly one variant predicate holds for each outcome", () => {
	// Given: one outcome of every variant
	for (const outcome of EVERY_VARIANT) {
		// When: every variant predicate is asked
		const held = [
			isSucceeded(outcome),
			isFailed(outcome),
			isSkipped(outcome),
			isBlocked(outcome),
			isCancelled(outcome),
		];

		// Then: exactly one holds
		assertEquals(
			held.filter(Boolean).length,
			1,
			"each outcome should be exactly one variant",
		);
	}
});

Deno.test("each group pair is a true complement", () => {
	// Given: one outcome of every variant
	for (const outcome of EVERY_VARIANT) {
		// When: each pair is asked

		// Then: exactly one of each pair holds
		assert(
			isPassing(outcome) !== isFailing(outcome),
			"an outcome should be either passing or failing, never both",
		);

		assert(
			isHealthy(outcome) !== isUnhealthy(outcome),
			"an outcome should be either healthy or unhealthy, never both",
		);
	}

	// Then: Cancelled is the one healthy but failing variant
	assert(
		isHealthy(Cancelled()) && isFailing(Cancelled()),
		"a cancellation should be healthy yet failing",
	);
});

Deno.test("passing, unhealthy and cancelled partition the variants", () => {
	// Given: one outcome of every variant
	for (const outcome of EVERY_VARIANT) {
		// When: each is classified
		const classes = [
			isPassing(outcome),
			isUnhealthy(outcome),
			isCancelled(outcome),
		];

		// Then: exactly one class holds
		assertEquals(
			classes.filter(Boolean).length,
			1,
			"each outcome should be exactly one of passing, unhealthy or cancelled",
		);
	}
});

Deno.test("predicates narrow, as Result's isOk does", () => {
	// Given: an outcome whose value type is a union
	/** The success's value, a string. */
	const OUT_DIR = "dist";

	/** The job a blocked job waited on. */
	const BLOCKER = "build";

	const outcome: JobEnd<string | number> = Succeeded(OUT_DIR);

	// When: it's checked with a refining predicate
	const refined = isSucceededAnd(
		outcome,
		(value): value is string => typeof value === "string",
	);

	// Then: union() reads the narrowed value with no further checks
	assert(refined, "a string success should pass a string refinement");
	const value: string = union(outcome);

	assertEquals(value, OUT_DIR, "the narrowed value should be the success's");

	// Then: a non-success narrows to its own payload
	const blocked: JobEnd<number> = Blocked([BLOCKER]);

	assert(isBlocked(blocked), "a blocked outcome should be Blocked");
	const by: readonly string[] = union(blocked);

	assertEquals(
		by,
		[BLOCKER],
		"a narrowed Blocked should read the keys it waited on",
	);
});

Deno.test("isSucceededAnd is false for a success that fails the predicate", () => {
	// Given: a success and a failure

	// When: both are tested against a predicate

	// Then: only a success whose value satisfies it passes
	assertEquals(
		isSucceededAnd(Succeeded(0), (n) => n > 1),
		false,
		"a success whose value fails the predicate should not pass",
	);

	assertEquals(
		isSucceededAnd(Failed<number>("x"), () => true),
		false,
		"a failure should not pass, whatever the predicate",
	);
});

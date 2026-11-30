/**
 * How the `GuardError` predicates tell how a guarded call failed: each
 * holds for its own kind, narrows the other type parameter to `never`, and
 * its `…And` form tests the value too, narrowing it with a type guard.
 */

import { union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Blocked, Failed, type GuardError } from "./core.ts";
import {
	isBlocked,
	isBlockedAnd,
	isFailed,
	isFailedAnd,
} from "./predicates.ts";

Deno.test("isFailed and isBlocked hold for their own kind only", () => {
	// Given: a failed and a blocked guard error
	const failed: GuardError<string, string> = Failed("timeout");
	const blocked: GuardError<string, string> = Blocked("open");

	// When: each predicate tests both

	// Then: each holds for its own kind
	assertEquals(
		[
			isFailed(failed),
			isFailed(blocked),
			isBlocked(blocked),
			isBlocked(failed),
		],
		[true, false, true, false],
		"isFailed and isBlocked should each hold for their own kind only",
	);
});

Deno.test("isFailed narrows the other type parameter to never", () => {
	/** The guarded call's own error. */
	const ERROR = "timeout";

	// Given: a failed guard error
	const error: GuardError<string, number> = Failed(ERROR);

	// When: it is narrowed
	assert(isFailed(error), "a Failed error should be failed");

	// Then: the error reads directly, and the details type is never
	const noDetails: GuardError<string, never> = error;

	assertEquals(
		union(noDetails),
		ERROR,
		"the narrowed error should read the call's own error",
	);
});

Deno.test("an …And predicate tests the value, and may narrow it", async (t) => {
	/** The guarded call's own error, one of the errors it may fail with. */
	const ERROR = "timeout";

	/** Why the breaker blocked a call. */
	const DETAILS = "open";

	// Given: a failed guard error over a union of errors
	const error: GuardError<"timeout" | "refused", string> = Failed(ERROR);

	// When: it is tested with a type guard and with plain predicates

	// Then: the guard narrows the error type, and the kind must match
	await t.step("a type guard narrows the error", () => {
		const isTimeout = (e: string): e is "timeout" => e === ERROR;

		assert(
			isFailedAnd(error, isTimeout),
			"isFailedAnd should hold when its type guard holds",
		);
		const timeout: "timeout" = union(error);

		assertEquals(timeout, ERROR, "the narrowed error should read directly");
	});
	await t.step("the wrong kind or a failing predicate never holds", () => {
		assertEquals(
			isFailedAnd(error, (e) => e === "refused"),
			false,
			"isFailedAnd should not hold when its predicate fails",
		);

		assertEquals(
			isBlockedAnd(error, () => true),
			false,
			"isBlockedAnd should not hold for a Failed error",
		);

		assertEquals(
			isBlockedAnd(Blocked(DETAILS), (d) => d === DETAILS),
			true,
			"isBlockedAnd should hold for a Blocked error whose predicate holds",
		);
	});
});

Deno.test("an …And test on a narrowed guard error keeps its false branch", () => {
	/** Why the breaker blocked the call. */
	const DETAILS = "open";

	// Given: a guard error already narrowed to Blocked
	const error: GuardError<string, string> = Blocked(DETAILS);

	assert(isBlocked(error), "a Blocked error should be blocked");

	// When: a failing predicate is tested on it
	const busy = isBlockedAnd(error, (details) => details === "busy");

	// Then: it doesn't hold, and the false branch still holds the Blocked error
	assertEquals(busy, false, "a predicate that fails should not hold");
	if (!isBlockedAnd(error, (details) => details === "busy")) {
		assertType<IsExact<typeof error, never>>(false);

		assertEquals(
			union(error),
			DETAILS,
			"the false branch should still read the Blocked error's details",
		);
	}
});

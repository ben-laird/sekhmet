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
	);
});

Deno.test("isFailed narrows the other type parameter to never", () => {
	// Given: a failed guard error
	const error: GuardError<string, number> = Failed("timeout");

	// When: it is narrowed
	assert(isFailed(error));

	// Then: the error reads directly, and the details type is never
	const noDetails: GuardError<string, never> = error;

	assertEquals(union(noDetails), "timeout");
});

Deno.test("an …And predicate tests the value, and may narrow it", async (t) => {
	// Given: a failed guard error over a union of errors
	const error: GuardError<"timeout" | "refused", string> = Failed("timeout");

	// When: it is tested with a type guard and with plain predicates

	// Then: the guard narrows the error type, and the kind must match
	await t.step("a type guard narrows the error", () => {
		const isTimeout = (e: string): e is "timeout" => e === "timeout";

		assert(isFailedAnd(error, isTimeout));
		const timeout: "timeout" = union(error);

		assertEquals(timeout, "timeout");
	});
	await t.step("the wrong kind or a failing predicate never holds", () => {
		assertEquals(
			isFailedAnd(error, (e) => e === "refused"),
			false,
		);

		assertEquals(
			isBlockedAnd(error, () => true),
			false,
		);

		assertEquals(
			isBlockedAnd(Blocked("open"), (d) => d === "open"),
			true,
		);
	});
});

Deno.test("an …And test on a narrowed guard error keeps its false branch", () => {
	// Given: a guard error already narrowed to Blocked
	const error: GuardError<string, string> = Blocked("open");

	assert(isBlocked(error));

	// When: a failing predicate is tested on it
	const busy = isBlockedAnd(error, (details) => details === "busy");

	// Then: it doesn't hold, and the false branch still holds the Blocked error
	assertEquals(busy, false);
	if (!isBlockedAnd(error, (details) => details === "busy")) {
		assertType<IsExact<typeof error, never>>(false);

		assertEquals(union(error), "open");
	}
});

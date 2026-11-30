/**
 * How the `GuardError` constructors build how a guarded call failed: a
 * `Failed` with the call's own error, or a `Blocked` with the details of
 * blocking, and how the type widens in both parameters.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import { Blocked, Failed, GuardError } from "./core.ts";

Deno.test("each constructor builds its variant of GuardError", () => {
	/** The guarded call's own error. */
	const ERROR = "timeout";

	/** Why the breaker blocked the call. */
	const DETAILS = "open";

	// Given: a failed and a blocked guard error
	const failed = Failed(ERROR);
	const blocked = Blocked(DETAILS);

	// When: each is read as an enum

	// Then: each is a GuardError, with its kind and what it holds
	assertInstanceOf(failed, GuardError, "Failed should build a GuardError");

	assertInstanceOf(blocked, Enum, "a GuardError should be an Enum");

	assertEquals(
		[unionKinds(failed), union(failed)],
		["Failed", ERROR],
		"Failed should build its kind, holding the call's error",
	);

	assertEquals(
		[unionKinds(blocked), union(blocked)],
		["Blocked", DETAILS],
		"Blocked should build its kind, holding the details",
	);
});

Deno.test("a GuardError is covariant in both type parameters", () => {
	// Given: a guard error over narrow types
	const narrow: GuardError<"timeout", "open"> = Failed("timeout");

	// When: it is widened, and the widening is reversed (never run)
	const wide: GuardError<string, string> = narrow;
	const misuse = (): void => {
		// @ts-expect-error: narrowing E is rejected
		const _narrowedE: GuardError<"timeout", string> = wide;
		// @ts-expect-error: narrowing C is rejected
		const _narrowedC: GuardError<string, "open"> = wide;
	};

	// Then: only the widening type-checks
	assertEquals(
		unionKinds(wide),
		"Failed",
		"the widened guard error should keep its kind",
	);

	assert(
		typeof misuse === "function",
		"the rejected narrowings should only be type-checked, never run",
	);
});

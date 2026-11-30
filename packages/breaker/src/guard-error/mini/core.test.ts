import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import { Blocked, Failed, GuardError } from "./core.ts";

Deno.test("each constructor builds its variant of GuardError", () => {
	// Given: a failed and a blocked guard error
	const failed = Failed("timeout");
	const blocked = Blocked("open");

	// When: each is read as an enum

	// Then: each is a GuardError, with its kind and what it holds
	assertInstanceOf(failed, GuardError);

	assertInstanceOf(blocked, Enum);

	assertEquals([unionKinds(failed), union(failed)], ["Failed", "timeout"]);

	assertEquals([unionKinds(blocked), union(blocked)], ["Blocked", "open"]);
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
	assertEquals(unionKinds(wide), "Failed");

	assert(typeof misuse === "function");
});

/** The main GuardError. */

import { union } from "@sekhmet/enum/core/mini";
import { assert, assertInstanceOf, assertStrictEquals } from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Blocked, Failed, GuardError } from "./mod.ts";

Deno.test("main GuardError is a mini one, and fromMini views a mini one", () => {
	// Given: a mini guard error, its main view, and a main one
	const miniError = mini.Failed("timeout");
	const view = GuardError.fromMini(miniError);
	const main = Blocked("open");

	// When: each is checked against both classes

	// Then: both are main and mini, and a main one views as itself
	assertInstanceOf(view, GuardError);

	assertInstanceOf(main, mini.GuardError);

	assertStrictEquals(GuardError.fromMini(main), main);
});

Deno.test("main GuardError methods narrow the error", () => {
	// Given: a main failed guard error
	const error: GuardError<string, string> = Failed("timeout");

	// When: it is tested with its methods

	// Then: they hold, and the narrowed error reads directly
	assert(error.isFailedAnd((cause) => cause === "timeout"));

	assert(!error.isBlocked());
	if (error.isFailed()) assertStrictEquals(union(error), "timeout");
});

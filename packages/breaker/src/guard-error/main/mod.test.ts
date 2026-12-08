/**
 * The main `GuardError`: a mini guard error with its predicates,
 * accessors, transforms and unwraps as methods, and `fromMini` to view a
 * mini one as main.
 */

import * as enumMini from "@sekhmet/enum/core/mini";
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
	assertInstanceOf(
		view,
		GuardError,
		"fromMini should view a mini guard error as a main one",
	);

	assertInstanceOf(
		main,
		mini.GuardError,
		"a main guard error should also be a mini one",
	);

	assertStrictEquals(
		GuardError.fromMini(main),
		main,
		"fromMini should return a main guard error unchanged",
	);
});

Deno.test("main GuardError methods narrow the error", () => {
	/** The guarded call's own error. */
	const ERROR = "timeout";

	// Given: a main failed guard error
	const error: GuardError<string, string> = Failed(ERROR);

	// When: it is tested with its methods

	// Then: they hold, and the narrowed error reads directly
	assert(
		error.isFailedAnd((cause) => cause === ERROR),
		"isFailedAnd should hold for the call's own error",
	);

	assert(!error.isBlocked(), "a Failed error should not be blocked");
	if (error.isFailed()) {
		assertStrictEquals(
			enumMini.union(error),
			ERROR,
			"the narrowed error should read the call's error directly",
		);
	}
});

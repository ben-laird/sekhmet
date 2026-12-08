/**
 * The main `FiberError`: a mini fiber error with its predicates, accessors
 * and unwraps as methods, and `fromMini` to view a mini one as main.
 */

import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Cancelled, Failed, FiberError } from "./mod.ts";

Deno.test("main FiberError is a mini one, and fromMini views a mini one", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: a mini fiber error, its main view, and a main one
	const miniValue = mini.Failed(ERROR);
	const view = FiberError.fromMini(miniValue);
	const main = Failed(ERROR);

	// When: each is checked against both classes

	// Then: both are main and mini, and a main value views as itself
	assertInstanceOf(
		view,
		FiberError,
		"fromMini should view a mini fiber error as a main one",
	);

	assertInstanceOf(
		main,
		mini.FiberError,
		"a main fiber error should also be a mini one",
	);

	assertEquals(
		view,
		main,
		"the main view should equal the main fiber error of the same kind",
	);

	assertStrictEquals(
		FiberError.fromMini(main),
		main,
		"fromMini should return a main fiber error unchanged",
	);
});

Deno.test("main FiberError methods test and read the fiber error", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: a main Failed fiber error and another kind
	const held = Failed(ERROR);
	const other = Cancelled();

	// When: they are tested and read with their methods

	// Then: each holds for its own kind, and the payload reads as main
	assert(
		held.isFailed() && !other.isFailed(),
		"isFailed() should hold for a Failed fiber error only",
	);

	assert(
		other.isCancelled() && !held.isCancelled(),
		"isCancelled() should hold for a Cancelled fiber error only",
	);

	assertEquals(
		held.failed().unwrap(),
		ERROR,
		"failed() should give a main Option of the typed error",
	);

	assertEquals(
		held.unwrapFailed(),
		ERROR,
		"unwrapFailed() should give the typed error",
	);
});

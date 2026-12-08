/**
 * The main `EffectError`: a mini effect error with its predicates, accessors
 * and unwraps as methods, and `fromMini` to view a mini one as main.
 */

import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { EffectError, ExceptionOccurred, Failed } from "./mod.ts";

Deno.test("main EffectError is a mini one, and fromMini views a mini one", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: a mini effect error, its main view, and a main one
	const miniValue = mini.Failed(ERROR);
	const view = EffectError.fromMini(miniValue);
	const main = Failed(ERROR);

	// When: each is checked against both classes

	// Then: both are main and mini, and a main value views as itself
	assertInstanceOf(
		view,
		EffectError,
		"fromMini should view a mini effect error as a main one",
	);

	assertInstanceOf(
		main,
		mini.EffectError,
		"a main effect error should also be a mini one",
	);

	assertEquals(
		view,
		main,
		"the main view should equal the main effect error of the same kind",
	);

	assertStrictEquals(
		EffectError.fromMini(main),
		main,
		"fromMini should return a main effect error unchanged",
	);
});

Deno.test("main EffectError methods test and read the effect error", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** What a callback threw. */
	const EXCEPTION: unknown = new Error("boom");

	// Given: a main Failed effect error and another kind
	const held = Failed(ERROR);
	const other = ExceptionOccurred(EXCEPTION);

	// When: they are tested and read with their methods

	// Then: each holds for its own kind, and the payload reads as main
	assert(
		held.isFailed() && !other.isFailed(),
		"isFailed() should hold for a Failed effect error only",
	);

	assert(
		other.isExceptionOccurred() && !held.isExceptionOccurred(),
		"isExceptionOccurred() should hold for a ExceptionOccurred effect error only",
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

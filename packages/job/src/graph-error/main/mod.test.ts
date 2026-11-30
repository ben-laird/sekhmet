/** The main GraphError: a mini one with methods. */

import * as miniEnum from "@sekhmet/enum/core/mini";
import { Option } from "@sekhmet/enum/option";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Cycle, GraphError } from "./mod.ts";

/** A cycle through two jobs. */
const PATH = ["a", "b", "a"];

Deno.test("main GraphError is a mini one, and fromMini views a mini one", () => {
	// Given: a mini error, its main view, and a main error
	const miniError = mini.DuplicateName("build");
	const view = GraphError.fromMini(miniError);
	const main = Cycle(PATH);

	// When: each is checked against both classes

	// Then: both are main and mini, and a main error views as itself
	assertInstanceOf(
		view,
		GraphError,
		"fromMini should view a mini graph error as a main one",
	);

	assertInstanceOf(
		main,
		mini.GraphError,
		"a main graph error should be a mini one",
	);

	assertEquals(
		miniEnum.unionKinds(view),
		"DuplicateName",
		"the main view should keep the mini error's variant",
	);

	assertStrictEquals(
		GraphError.fromMini(main),
		main,
		"fromMini should return a main graph error unchanged",
	);
});

Deno.test("main GraphError methods read it, and return main values", () => {
	// Given: a main Cycle error
	const error = Cycle(PATH);

	// When: it is read with its methods
	const cycle = error.cycle();

	// Then: they narrow and read it, and an accessor gives a main Option
	assert(
		error.isCycleAnd(({ path }) => path === PATH),
		"a Cycle error should be a Cycle, with its path",
	);

	assert(!error.isDuplicateName(), "a Cycle error should not be DuplicateName");

	assertInstanceOf(cycle, Option, "an accessor should give a main Option");

	assertStrictEquals(
		error.unwrapCycle().path,
		PATH,
		"unwrapCycle should give the path the error names",
	);

	assert(
		error.duplicateKey().isNone(),
		"duplicateKey should be None for a Cycle",
	);
});

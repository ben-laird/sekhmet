/**
 * The GraphError constructors: one per variant, each building a
 * `GraphError` of its own kind that names what it was given.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import {
	Cycle,
	DuplicateKey,
	DuplicateName,
	GraphError,
	UndeclaredGuardRead,
} from "./core.ts";

/** The job name the errors below share. */
const NAME = "build";

Deno.test("each constructor builds its variant of GraphError", () => {
	// Given: one error of each kind
	const errors: GraphError[] = [
		DuplicateName(NAME),
		DuplicateKey({ key: "linux", names: [NAME, "test-linux"] }),
		UndeclaredGuardRead({ job: NAME, guard: "lint failed", read: "lint" }),
		Cycle([NAME, "lint", NAME]),
	];

	// When: each is read as an enum
	const kinds = errors.map((error) => unionKinds(error));

	// Then: each is a GraphError of its own kind
	for (const error of errors) {
		assertInstanceOf(
			error,
			GraphError,
			"each constructor should build a GraphError",
		);
	}

	assertInstanceOf(errors[0], Enum, "a graph error should be an Enum");

	assertEquals(
		kinds,
		["DuplicateName", "DuplicateKey", "UndeclaredGuardRead", "Cycle"],
		"each constructor should build its own kind",
	);
});

Deno.test("DuplicateName and Cycle wrap their argument in what the variant names", () => {
	// Given: a shared name, and a cycle through it
	const path = [NAME, "lint", NAME];

	// When: each error is built from a bare value
	const duplicate = DuplicateName(NAME);
	const cycle = Cycle(path);

	// Then: each names it under its field
	assertEquals(
		union(duplicate),
		{ name: NAME },
		"DuplicateName should name the shared name",
	);

	assertEquals(union(cycle), { path }, "Cycle should name its path");
});

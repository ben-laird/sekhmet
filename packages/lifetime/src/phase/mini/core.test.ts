/**
 * How the `Phase` constructors build a phase: one variant per stage of a
 * lifetime, each an `Enum` holding its own value.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { Alive, Ended, Ending, Phase } from "./core.ts";

Deno.test("each constructor builds its variant of Phase", () => {
	/** The value the lifetime holds: the port it serves on. */
	const PORT = 5432;

	/** The cause the lifetime ends with. */
	const CAUSE = "shutdown";

	/** A clean end's report, holding its cause. */
	const REPORT = Ok(CAUSE);

	// Given: one phase of each kind
	const phases: Phase<number, string>[] = [
		Alive(PORT),
		Ending(CAUSE),
		Ended(REPORT),
	];

	// When: each is read as an enum

	// Then: each is a Phase, with its kind and what it holds
	for (const phase of phases) {
		assertInstanceOf(phase, Phase, "each constructor should build a Phase");

		assertInstanceOf(phase, Enum, "each phase should be an Enum");
	}

	assertEquals(
		phases.map(unionKinds),
		["Alive", "Ending", "Ended"],
		"each constructor should build its own kind",
	);

	assertEquals(
		phases.map(union),
		[PORT, CAUSE, REPORT],
		"each phase should hold the value it was built with",
	);
});

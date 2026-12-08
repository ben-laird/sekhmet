/**
 * How the `SetupEnd` constructors build a setup end: one variant per reason
 * a resource's setup is torn down, each an `Enum` holding its own value.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { Ended, InitPanicked, SetupEnd } from "./core.ts";

Deno.test("each constructor builds its variant of SetupEnd", () => {
	/** The cause the resource's lifetime ended with. */
	const CAUSE = "done";

	/** The panic `init` panicked with. */
	const FAILURE = new Panic({ message: "handshake failed", cause: null });

	// Given: one setup end of each kind
	const ends: SetupEnd<string>[] = [Ended(CAUSE), InitPanicked(FAILURE)];

	// When: each is read as an enum

	// Then: each is a SetupEnd, with its kind and what it holds
	for (const end of ends) {
		assertInstanceOf(end, SetupEnd, "each constructor should build a SetupEnd");

		assertInstanceOf(end, Enum, "each setup end should be an Enum");
	}

	assertEquals(
		ends.map(unionKinds),
		["Ended", "InitPanicked"],
		"each constructor should build its own kind",
	);

	assertEquals(
		ends.map(union),
		[CAUSE, FAILURE],
		"each setup end should hold the value it was built with",
	);
});

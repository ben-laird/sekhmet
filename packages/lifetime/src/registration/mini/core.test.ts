/**
 * How the `Registration` constructors build a registration: one variant per
 * thing `defer` can do with a cleanup, each an `Enum` holding what it holds.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { resolved } from "@sekhmet/vow/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { AfterEnd, DuringEnd, Registered, Registration } from "./core.ts";

Deno.test("each constructor builds its variant of Registration", () => {
	/** Removes the cleanup, as a lifetime's would. */
	const UNREGISTER = () => true;

	/** A cleanup's run that went cleanly. */
	const RAN = resolved(Ok(undefined));

	// Given: one registration of each kind
	const registrations = [Registered(UNREGISTER), DuringEnd(), AfterEnd(RAN)];

	// When: each is read as an enum

	// Then: each is a Registration, with its kind and what it holds
	for (const registration of registrations) {
		assertInstanceOf(
			registration,
			Registration,
			"each constructor should build a Registration",
		);

		assertInstanceOf(registration, Enum, "each registration should be an Enum");
	}

	assertEquals(
		registrations.map(unionKinds),
		["Registered", "DuringEnd", "AfterEnd"],
		"each constructor should build its own kind",
	);

	assertEquals(
		registrations.map(union),
		[UNREGISTER, undefined, RAN],
		"each registration should hold the value it was built with",
	);
});

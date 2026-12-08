/**
 * How the `Adoption` constructors build an adoption: one variant per thing
 * `adopt` can do with a child, none of which holds a value.
 */

import { Enum, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import {
	Adopted,
	Adoption,
	AlreadyOwned,
	ChildEnded,
	ParentEnded,
	WouldCycle,
} from "./core.ts";

Deno.test("each constructor builds its variant of Adoption", () => {
	// Given: one adoption of each kind
	const adoptions = [
		Adopted(),
		AlreadyOwned(),
		WouldCycle(),
		ChildEnded(),
		ParentEnded(),
	];

	// When: each is read as an enum

	// Then: each is an Adoption, of its own kind
	for (const adoption of adoptions) {
		assertInstanceOf(
			adoption,
			Adoption,
			"each constructor should build an Adoption",
		);

		assertInstanceOf(adoption, Enum, "each adoption should be an Enum");
	}

	assertEquals(
		adoptions.map(unionKinds),
		["Adopted", "AlreadyOwned", "WouldCycle", "ChildEnded", "ParentEnded"],
		"each constructor should build its own kind",
	);
});

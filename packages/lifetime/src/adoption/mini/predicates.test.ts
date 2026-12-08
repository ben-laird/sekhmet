/**
 * How the `Adoption` predicates tell an adoption's kind: each holds for
 * its own kind.
 */

import { assertEquals } from "@std/assert";
import {
	Adopted,
	type Adoption,
	AlreadyOwned,
	ChildEnded,
	ParentEnded,
	WouldCycle,
} from "./core.ts";
import {
	isAdopted,
	isAlreadyOwned,
	isChildEnded,
	isParentEnded,
	isWouldCycle,
} from "./predicates.ts";

/** One adoption of each kind, in order. */
const adoptions: Adoption[] = [
	Adopted(),
	AlreadyOwned(),
	WouldCycle(),
	ChildEnded(),
	ParentEnded(),
];

Deno.test("each predicate holds for its own kind only", () => {
	// Given: one adoption of each kind

	// When: each predicate tests every adoption
	const table = [
		isAdopted,
		isAlreadyOwned,
		isWouldCycle,
		isChildEnded,
		isParentEnded,
	].map((is) => {
		return adoptions.map((each) => is(each));
	});

	// Then: each holds on the diagonal alone
	assertEquals(
		table,
		[
			[true, false, false, false, false],
			[false, true, false, false, false],
			[false, false, true, false, false],
			[false, false, false, true, false],
			[false, false, false, false, true],
		],
		"isAdopted, isAlreadyOwned, isWouldCycle, isChildEnded and isParentEnded should each hold for their own kind only",
	);
});

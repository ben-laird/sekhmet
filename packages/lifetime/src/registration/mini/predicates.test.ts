/**
 * How the `Registration` predicates tell a registration's kind: each holds for
 * its own kind, narrows the registration to what it holds, and its `…And` form
 * tests that value too.
 */

import { union } from "@sekhmet/enum/core/mini";
import { isOk, Ok } from "@sekhmet/enum/result/mini";
import type { Panic } from "@sekhmet/panic/mini";
import { isResolvedAnd, resolved } from "@sekhmet/vow/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { AfterEnd, DuringEnd, Registered, type Registration } from "./core.ts";
import {
	isAfterEnd,
	isAfterEndAnd,
	isDuringEnd,
	isRegistered,
	isRegisteredAnd,
} from "./predicates.ts";

/** Removes the cleanup, as a lifetime's would. */
const UNREGISTER = () => true;

/** A cleanup's run that went cleanly. */
const RAN = resolved(Ok<void, Panic<unknown>>(undefined));

/** One registration of each kind, in order. */
const registrations: Registration[] = [
	Registered(UNREGISTER),
	DuringEnd(),
	AfterEnd(RAN),
];

Deno.test("each predicate holds for its own kind only", () => {
	// Given: one registration of each kind

	// When: each predicate tests every registration
	const table = [isRegistered, isDuringEnd, isAfterEnd].map((is) => {
		return registrations.map((each) => is(each));
	});

	// Then: each holds on the diagonal alone
	assertEquals(
		table,
		[
			[true, false, false],
			[false, true, false],
			[false, false, true],
		],
		"isRegistered, isDuringEnd and isAfterEnd should each hold for their own kind only",
	);
});

Deno.test("a predicate narrows the registration to what it holds", () => {
	// Given: a Registered registration, typed as any registration
	const value: Registration = Registered(UNREGISTER);

	// When: it is narrowed
	assert(isRegistered(value), "a Registered registration should be Registered");

	// Then: the function that unregisters it reads directly
	assertEquals(
		union(value),
		UNREGISTER,
		"the narrowed registration should read as the function that unregisters it",
	);
});

Deno.test("each …And predicate tests the value too", () => {
	// Given: registrations of each kind that holds a value

	// When: each is tested with a predicate that holds, one that doesn't, and
	// on another kind
	const results = [
		isRegisteredAnd(
			Registered(UNREGISTER),
			(unregister) => unregister === UNREGISTER,
		),
		isRegisteredAnd(Registered(UNREGISTER), () => false),
		isRegisteredAnd(DuringEnd(), () => true),
		isAfterEndAnd(AfterEnd(RAN), (ran) => isResolvedAnd(ran, isOk)),
		isAfterEndAnd(AfterEnd(RAN), () => false),
		isAfterEndAnd(Registered(UNREGISTER), () => true),
	];

	// Then: only the right kind with a holding predicate passes
	assertEquals(
		results,
		[true, false, false, true, false, false],
		"an …And predicate should hold only for its kind with a predicate that holds",
	);
});

Deno.test("an …And test on a narrowed registration keeps its false branch", () => {
	// Given: a registration already narrowed to Registered
	const value: Registration = Registered(UNREGISTER);

	assert(isRegistered(value), "a Registered registration should be Registered");

	// When: a failing predicate is tested on it
	const held = isRegisteredAnd(value, () => false);

	// Then: it doesn't hold, and the false branch still holds the Registered registration
	assertEquals(held, false, "a predicate that fails should not hold");
	if (!isRegisteredAnd(value, () => false)) {
		assertType<IsExact<typeof value, never>>(false);

		assertEquals(
			union(value),
			UNREGISTER,
			"the false branch should still read the Registered registration",
		);
	}
});

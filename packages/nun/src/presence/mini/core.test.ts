/**
 * `Presence`: its constructors, predicates, accessors and unwraps, which
 * tell an observer attaching from one detaching and read the count each
 * leaves.
 */

import { Enum, match, unionKinds } from "@sekhmet/enum/core/mini";
import { isNone, Some } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
import { count, joined, left } from "./accessors.ts";
import { type Headcount, Joined, Left, Presence } from "./core.ts";
import { isJoined, isJoinedAnd, isLeft, isLeftAnd } from "./predicates.ts";
import {
	expectJoined,
	expectLeft,
	unwrapJoined,
	unwrapLeft,
} from "./unwrap.ts";

/** The count after a second observer attaches. */
const TWO: Headcount = { count: 2 };

/** The count once the last observer detaches. */
const NOBODY: Headcount = { count: 0 };

Deno.test("each constructor builds its variant of Presence", () => {
	// Given: one presence of each kind
	const events = [Joined(TWO), Left(NOBODY)];

	// When: their kinds are read
	const kinds = events.map((presence) => unionKinds(presence));

	// Then: each is a Presence and an Enum, of its own kind
	for (const presence of events) {
		assertInstanceOf(
			presence,
			Presence,
			"each constructor should build a Presence",
		);

		assertInstanceOf(presence, Enum, "each Presence should be an Enum");
	}

	assertEquals(
		kinds,
		["Joined", "Left"],
		"each constructor should build its own variant",
	);
});

Deno.test("the predicates tell Joined from Left, and test the count", () => {
	// Given: a Joined and a Left
	const arrived = Joined(TWO);
	const gone = Left(NOBODY);

	// When: each predicate tests both
	const tested = [
		isJoined(arrived),
		isJoined(gone),
		isLeft(arrived),
		isLeft(gone),
	];

	// Then: each holds only for its variant, and the And forms test the count
	assertEquals(
		tested,
		[true, false, false, true],
		"each predicate should hold only for its own variant",
	);

	assertEquals(
		isLeftAnd(gone, ({ count }) => count === 0),
		true,
		"isLeftAnd should hold for the last observer leaving",
	);

	assertEquals(
		isJoinedAnd(arrived, ({ count }) => count === 0),
		false,
		"isJoinedAnd should fail when the count doesn't pass",
	);
});

Deno.test("the accessors read each variant's headcount, and count reads either", () => {
	// Given: a Joined and a Left
	const arrived = Joined(TWO);
	const gone = Left(NOBODY);

	// When: they are read
	const read = [joined(arrived), left(gone)];

	// Then: each accessor reads its own variant only, and count reads both
	assertEquals(
		read,
		[Some(TWO), Some(NOBODY)],
		"each accessor should read its own variant's headcount",
	);

	assertEquals(
		isNone(joined(gone)) && isNone(left(arrived)),
		true,
		"an accessor should read nothing from the other variant",
	);

	assertEquals(
		[count(arrived), count(gone)],
		[TWO.count, NOBODY.count],
		"count should read the headcount of either variant",
	);
});

Deno.test("the unwraps take a variant's headcount, or panic", () => {
	// Given: a Joined and a Left
	const arrived = Joined(TWO);
	const gone = Left(NOBODY);

	// When: each is unwrapped as its own variant
	const taken = [unwrapJoined(arrived), unwrapLeft(gone)];

	// Then: they give the headcounts, and the wrong variant panics
	assertEquals(taken, [TWO, NOBODY], "each unwrap should take the headcount");

	assertThrows(
		() => expectJoined(gone, "a join"),
		Panic,
		"a join",
		"expectJoined should panic with its message on a Left",
	);

	assertThrows(
		() => expectLeft(arrived, "a leave"),
		Panic,
		"a leave",
		"expectLeft should panic with its message on a Joined",
	);
});

Deno.test("match runs the presence's own arm", () => {
	// Given: arms for both variants
	const describe = (presence: Presence): string => {
		return match(presence)({
			Joined: ({ count }) => `+${count}`,
			Left: ({ count }) => `-${count}`,
		});
	};

	// When: each kind is described
	const described = [Joined(TWO), Left(NOBODY)].map(describe);

	// Then: each ran its own arm
	assertEquals(
		described,
		["+2", "-0"],
		"match should run each presence's own arm",
	);
});

/**
 * `Ending`: how a stream ended when nothing failed, `Done` or
 * `Closed({ by })`, with its predicates, accessor, unwraps and match.
 */

import { Enum, unionKinds } from "@sekhmet/enum/core/mini";
import { isNone, Some } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
import { closed } from "./accessors.ts";
import { Closed, type Closing, Done, Ending } from "./core.ts";
import { match } from "./match.ts";
import { isClosed, isClosedAnd, isDone } from "./predicates.ts";
import { expectClosed, unwrapClosed } from "./unwrap.ts";

/** Who closed the connection in these tests. */
const BY_RECEIVER: Closing = { by: "receiver" };

Deno.test("each constructor builds its variant of Ending", () => {
	// Given: one ending of each kind
	const endings = [Done(), Closed(BY_RECEIVER)];

	// When: their kinds are read
	const kinds = endings.map((ending) => unionKinds(ending));

	// Then: each is an Ending and an Enum, of its own kind
	for (const ending of endings) {
		assertInstanceOf(ending, Ending, "each constructor should build an Ending");

		assertInstanceOf(ending, Enum, "each Ending should be an Enum");
	}

	assertEquals(
		kinds,
		["Done", "Closed"],
		"each constructor should build its own variant",
	);
});

Deno.test("the predicates tell Done from Closed, and test who closed", () => {
	// Given: a Done and a Closed
	const done = Done();
	const severed = Closed(BY_RECEIVER);

	// When: each predicate tests both
	const tested = [
		isDone(done),
		isDone(severed),
		isClosed(done),
		isClosed(severed),
	];

	// Then: each holds only for its variant, and isClosedAnd tests the closer
	assertEquals(
		tested,
		[true, false, false, true],
		"each predicate should hold only for its own variant",
	);

	assertEquals(
		isClosedAnd(severed, ({ by }) => by === "receiver"),
		true,
		"isClosedAnd should hold when the closer passes",
	);

	assertEquals(
		isClosedAnd(severed, ({ by }) => by === "sender"),
		false,
		"isClosedAnd should fail when the closer doesn't pass",
	);
});

Deno.test("closed reads who closed, and the unwraps take it or panic", () => {
	// Given: a Done and a Closed
	const done = Done();
	const severed = Closed(BY_RECEIVER);

	// When: they are read
	const read = closed(severed);

	// Then: Closed gives who closed it, and Done gives nothing or panics
	assertEquals(read, Some(BY_RECEIVER), "closed should read the closer");

	assertEquals(isNone(closed(done)), true, "a Done should hold no closer");

	assertEquals(
		unwrapClosed(severed),
		BY_RECEIVER,
		"unwrapClosed should take the closer",
	);

	assertThrows(
		() => expectClosed(done, "a close"),
		Panic,
		"a close",
		"expectClosed should panic with its message on a Done",
	);
});

Deno.test("match runs the ending's own arm", () => {
	// Given: arms for both variants
	const describe = (ending: Ending): string => {
		return match(ending)({
			Done: () => "done",
			Closed: ({ by }) => `closed by ${by}`,
		});
	};

	// When: each kind is described
	const described = [Done(), Closed(BY_RECEIVER)].map(describe);

	// Then: each ran its own arm
	assertEquals(
		described,
		["done", "closed by receiver"],
		"match should run each ending's own arm",
	);
});

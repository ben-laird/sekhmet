import { Enum, unionKinds } from "@sekhmet/enum/core/mini";
import { isNone, isSome, unwrap } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic";
import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
import { Closed, Done, Failed, Next } from "@/src/signal/mini/core.ts";
import { ended, expectEnded, panicked, unwrapEnded } from "./accessors.ts";
import {
	Active,
	Ended,
	Panicked,
	SubscriptionStatus,
	Unsubscribed,
} from "./core.ts";
import {
	isActive,
	isEnded,
	isEndedAnd,
	isPanicked,
	isUnsubscribed,
} from "./predicates.ts";

const ALL: SubscriptionStatus[] = [
	Active(),
	Ended(Closed({ by: "receiver" })),
	Unsubscribed(),
	Panicked("bug"),
];

Deno.test("each constructor builds its variant of SubscriptionStatus", () => {
	// Given: one status of each kind
	// When: their kinds are read
	const kinds = ALL.map((status) => unionKinds(status));

	// Then: each is a SubscriptionStatus and an Enum, of its own kind
	for (const status of ALL) {
		assertInstanceOf(status, SubscriptionStatus);
		assertInstanceOf(status, Enum);
	}
	assertEquals(kinds, ["Active", "Ended", "Unsubscribed", "Panicked"]);
});

Deno.test("Ended holds any terminal, and takes no Next", () => {
	// Given: each kind of terminal
	const terminals = [Done(), Failed("x"), Closed({ by: "sender" })];

	// When: each is ended with
	const statuses = terminals.map(Ended);

	// Then: each holds its terminal, and a Next doesn't compile
	assertEquals(
		statuses.map((status) => unionKinds(unwrapEnded(status))),
		["Done", "Failed", "Closed"],
	);
	const misuse = (): void => {
		// @ts-expect-error: a Signal<number> may be Next, so it is no terminal
		Ended(Next(1));
	};
	assertEquals(typeof misuse, "function");
});

Deno.test("each predicate holds for exactly its own variant", () => {
	// Given: one status of each kind
	// When: every predicate tests every status
	const table = [isActive, isEnded, isUnsubscribed, isPanicked].map((is) => {
		return ALL.map((status) => is(status));
	});

	// Then: the table is the identity, and isEndedAnd tests the terminal
	assertEquals(table, [
		[true, false, false, false],
		[false, true, false, false],
		[false, false, true, false],
		[false, false, false, true],
	]);
	assertEquals(
		isEndedAnd(ALL[1] ?? Active(), (t) => unionKinds(t) === "Closed"),
		true,
	);
	assertEquals(
		isEndedAnd(ALL[1] ?? Active(), (t) => unionKinds(t) === "Done"),
		false,
	);
});

Deno.test("ended reads the terminal, and the unwraps take it or panic", () => {
	// Given: an ended and an active status
	const done = Ended(Done());
	const active = Active();

	// When: each is read
	// Then: only the ended one gives its terminal
	assertEquals(isSome(ended(done)), true);
	assertEquals(unionKinds(unwrap(ended(done))), "Done");
	assertEquals(isNone(ended(active)), true);
	assertEquals(unionKinds(expectEnded(done, "ended")), "Done");
	assertThrows(
		() => expectEnded(active, "wanted an end"),
		Panic,
		"wanted an end",
	);
	assertThrows(() => unwrapEnded(Unsubscribed()), Panic);
});

Deno.test("panicked reads what an observer threw", () => {
	// Given: a panicked and an ended status
	// When: each is read
	// Then: only the panicked one gives its payload
	assertEquals(unwrap(panicked(Panicked("bug"))), "bug");
	assertEquals(isNone(panicked(Ended(Done()))), true);
});

import { Enum, unionKinds } from "@sekhmet/enum/core/mini";
import { isNone, isSome, unwrap } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
import { Closed, Done, Failed, Next } from "@/src/signal/mini/core.ts";
import { ended, expectEnded, unwrapEnded } from "./accessors.ts";
import { Active, Ended, SubscriptionStatus, Unsubscribed } from "./core.ts";
import { isActive, isEnded, isEndedAnd, isUnsubscribed } from "./predicates.ts";

const ALL: SubscriptionStatus[] = [
	Active(),
	Ended(Closed({ by: "receiver" })),
	Unsubscribed(),
];

Deno.test("each constructor builds its variant of SubscriptionStatus", () => {
	// Given: one status of each kind

	// When: their kinds are read
	const kinds = ALL.map((status) => unionKinds(status));

	// Then: each is a SubscriptionStatus and an Enum, of its own kind
	for (const status of ALL) {
		assertInstanceOf(
			status,
			SubscriptionStatus,
			"each constructor should build a SubscriptionStatus",
		);

		assertInstanceOf(status, Enum, "each SubscriptionStatus should be an Enum");
	}

	assertEquals(
		kinds,
		["Active", "Ended", "Unsubscribed"],
		"each constructor should build its own variant",
	);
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
		"Ended should hold the terminal that ended it",
	);
	const misuse = (): void => {
		// @ts-expect-error: a Signal<number> may be Next, so it is no terminal
		Ended(Next(1));
	};

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

Deno.test("each predicate holds for exactly its own variant", () => {
	// Given: one status of each kind

	// When: every predicate tests every status
	const table = [isActive, isEnded, isUnsubscribed].map((is) => {
		return ALL.map((status) => is(status));
	});

	// Then: the table is the identity, and isEndedAnd tests the terminal
	assertEquals(
		table,
		[
			[true, false, false],
			[false, true, false],
			[false, false, true],
		],
		"each is\u2026 predicate should hold for its own variant only",
	);

	assertEquals(
		isEndedAnd(ALL[1] ?? Active(), (t) => unionKinds(t) === "Closed"),
		true,
		"isEndedAnd should hold when the terminal passes",
	);

	assertEquals(
		isEndedAnd(ALL[1] ?? Active(), (t) => unionKinds(t) === "Done"),
		false,
		"isEndedAnd should not hold when the terminal fails",
	);
});

Deno.test("ended reads the terminal, and the unwraps take it or panic", () => {
	// Given: an ended and an active status
	const done = Ended(Done());
	const active = Active();

	// When: each is read

	// Then: only the ended one gives its terminal
	assertEquals(isSome(ended(done)), true, "ended should be Some for Ended");

	assertEquals(
		unionKinds(unwrap(ended(done))),
		"Done",
		"ended should read the terminal",
	);

	assertEquals(isNone(ended(active)), true, "ended should be None for Active");

	assertEquals(
		unionKinds(expectEnded(done, "ended")),
		"Done",
		"expectEnded should take the terminal",
	);

	assertThrows(
		() => expectEnded(active, "wanted an end"),
		Panic,
		"wanted an end",
		"expectEnded on Active should panic with its message",
	);

	assertThrows(
		() => unwrapEnded(Unsubscribed()),
		Panic,
		"SubscriptionStatus unwrapEnded failed!",
		"unwrapEnded on Unsubscribed should panic",
	);
});

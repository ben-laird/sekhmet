import { union, unionKinds } from "@sekhmet/enum/core/mini";
import { unwrap } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assertEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { panicked } from "./accessors.ts";
import {
	Closed,
	type Closing,
	Done,
	Failed,
	Next,
	Panicked,
	type Signal,
} from "./core.ts";
import {
	isClosed,
	isClosedAnd,
	isDone,
	isFailed,
	isFailedAnd,
	isNext,
	isNextAnd,
	isPanicked,
	isPanickedAnd,
	isTerminal,
} from "./predicates.ts";
import { map } from "./transform.ts";
import { unwrapNextOr, unwrapPanicked } from "./unwrap.ts";

const ALL: Signal<number, string>[] = [
	Next(2),
	Done(),
	Failed("offline"),
	Closed({ by: "sender" }),
];

Deno.test("each is… predicate holds for exactly its own variant", () => {
	// Given: one signal of each kind

	// When: every predicate tests every signal
	const table = [isNext, isDone, isFailed, isClosed].map((is) => {
		return ALL.map((signal) => is(signal));
	});

	// Then: the table is the identity
	assertEquals(
		table,
		[
			[true, false, false, false],
			[false, true, false, false],
			[false, false, true, false],
			[false, false, false, true],
		],
		"each is\u2026 predicate should hold for its own variant only",
	);
});

Deno.test("isTerminal holds for every variant but Next", () => {
	// Given: one signal of each kind

	// When: each is tested
	const terminal = ALL.map((signal) => isTerminal(signal));

	// Then: only Next is not terminal
	assertEquals(
		terminal,
		[false, true, true, true],
		"isTerminal should hold for every variant but Next",
	);
});

Deno.test("the …And predicates test what the variant holds", () => {
	// Given: a value, an error and a closing
	const value: Signal<number | string> = Next(2);

	// When: each is tested with a predicate that holds and one that doesn't

	// Then: only the matching variant with a passing predicate holds
	assertEquals(
		isNextAnd(Next(2), (n) => n === 2),
		true,
		"isNextAnd should hold when the value passes",
	);

	assertEquals(
		isNextAnd(Next(3), (n) => n === 2),
		false,
		"isNextAnd should not hold when the value fails",
	);

	assertEquals(
		isNextAnd(Done<number>(), () => true),
		false,
		"isNextAnd should not hold for a terminal",
	);

	assertEquals(
		isFailedAnd(Failed("x"), (e) => e === "x"),
		true,
		"isFailedAnd should hold when the error passes",
	);

	assertEquals(
		isFailedAnd(Failed("x"), (e) => e === "y"),
		false,
		"isFailedAnd should not hold when the error fails",
	);

	assertEquals(
		isClosedAnd(Closed({ by: "sender" }), ({ by }) => by === "sender"),
		true,
		"isClosedAnd should hold when the closing passes",
	);

	assertEquals(
		isClosedAnd(Done(), () => true),
		false,
		"isClosedAnd should not hold for another variant",
	);
	if (isNextAnd(value, (v): v is number => typeof v === "number")) {
		const narrowed: Signal<number, string> = value;

		assertEquals(
			union(narrowed),
			2,
			"the narrowed signal should read its payload directly",
		);
	}
});

Deno.test("the predicates narrow the variant so its payload reads directly", () => {
	// Given: a closed signal typed as any signal
	const signal: Signal<number, string> = Closed({ by: "receiver" });

	// When: it is narrowed
	if (isClosed(signal)) {
		const closing = union(signal);

		// Then: the payload is a Closing
		assertType<IsExact<typeof closing, Closing>>(true);

		assertEquals(
			closing.by,
			"receiver",
			"the narrowed closing should read its by directly",
		);
	}
});

Deno.test("Panicked is a terminal holding what a bug threw", () => {
	// Given: a panicked signal
	const signal: Signal<number, string> = Panicked("bug");

	// When: it is tested, read, unwrapped and mapped

	// Then: only the Panicked readers see it, and map passes it through
	assertEquals(isPanicked(signal), true, "the signal should be Panicked");

	assertEquals(
		isPanickedAnd(signal, (p) => p === "bug"),
		true,
		"isPanickedAnd should read the payload",
	);

	assertEquals(isTerminal(signal), true, "Panicked should be a terminal");

	assertEquals(
		isNext(signal) || isDone(signal) || isFailed(signal) || isClosed(signal),
		false,
		"Panicked should be no other variant",
	);

	assertEquals(
		unwrap(panicked(signal)),
		"bug",
		"panicked should read the payload",
	);

	assertEquals(
		unwrapPanicked(signal),
		"bug",
		"unwrapPanicked should take the payload",
	);

	assertEquals(
		unwrapNextOr(signal, 0),
		0,
		"a Panicked should fall back like any terminal",
	);

	assertEquals(
		unionKinds(map(signal, (n) => n + 1)),
		"Panicked",
		"map should pass Panicked through",
	);

	assertThrows(
		() => unwrapPanicked(Next(1)),
		Panic,
		"Signal unwrapPanicked failed!",
		"unwrapping Panicked from Next should panic",
	);
});

import { Enum, match, unionKinds } from "@sekhmet/enum/core/mini";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Closed, Done, Failed, Next, Signal, type Terminal } from "./core.ts";
import { isTerminal } from "./predicates.ts";

Deno.test("each constructor builds its variant of Signal", () => {
	// Given: one signal of each kind
	const signals: Signal<number, string>[] = [
		Next(1),
		Done(),
		Failed("offline"),
		Closed({ by: "sender" }),
	];

	// When: their kinds are read
	const kinds = signals.map((signal) => unionKinds(signal));

	// Then: each is a Signal and an Enum, of its own kind
	for (const signal of signals) {
		assertInstanceOf(signal, Signal, "each constructor should build a Signal");

		assertInstanceOf(signal, Enum, "each Signal should be an Enum");
	}

	assertEquals(
		kinds,
		["Next", "Done", "Failed", "Closed"],
		"each constructor should build its own variant",
	);
});

Deno.test("matching a Signal is exhaustive over its four variants", () => {
	// Given: a describer that matches every variant
	const describe = (signal: Signal<number, string>): string => {
		return match(signal)({
			Next: (value) => `next ${value}`,
			Done: () => "done",
			Failed: (error) => `failed ${String(error)}`,
			Closed: ({ by }) => `closed by ${by}`,
			Panicked: () => "panicked",
		});
	};

	// When: each kind is described
	const described = [
		Next(1),
		Done(),
		Failed("x"),
		Closed({ by: "receiver" }),
	].map(describe);

	// Then: each arm ran, and leaving out the Closed arm does not compile
	assertEquals(
		described,
		["next 1", "done", "failed x", "closed by receiver"],
		"the match should cover every variant",
	);
	const misuse = (signal: Signal<number, string>): string => {
		// @ts-expect-error: the Closed arm is missing
		return match(signal)({
			Next: () => "",
			Done: () => "",
			Failed: () => "",
		});
	};

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

Deno.test("a Signal is covariant in its value type", () => {
	// Given: a signal of a narrow value type
	const narrow: Signal<"a"> = Next("a");

	// When: it is widened, and a wide one narrowed (never run)
	const wide: Signal<string> = narrow;
	const misuse = (): void => {
		// @ts-expect-error: narrowing the value type is rejected
		const _narrowed: Signal<"a"> = wide;
	};

	// Then: widening kept the value, and narrowing never compiled
	assertEquals(wide, Next("a"), "a signal should widen to a wider value type");

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

Deno.test("a terminal fits a signal of any type, but a Next is not a terminal", () => {
	// Given: a done signal narrowed to a terminal
	const signal: Signal<number, string> = Done();

	// When: it is narrowed and widened again
	assert(isTerminal(signal), "every variant but Next should be a terminal");
	const terminal: Terminal<string> = signal;
	const asStrings: Signal<string, string> = terminal;

	// Then: it keeps its kind, and a Next can't be called a terminal
	assertEquals(
		unionKinds(asStrings),
		"Done",
		"a terminal should fit a signal of any type",
	);
	assertType<IsExact<ReturnType<typeof Next<number>>, Signal<number>>>(true);
	const misuse = (): void => {
		// @ts-expect-error: a Signal that may be Next is not a Terminal
		const _terminal: Terminal = Next(1);
	};

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

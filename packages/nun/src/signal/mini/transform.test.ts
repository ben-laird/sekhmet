import { assertEquals } from "@std/assert";
import { Closed, Done, Failed, Next, type Signal } from "./core.ts";
import { map } from "./transform.ts";

Deno.test("map maps a Next's value and passes every terminal through", () => {
	// Given: one signal of each kind
	const signals: Signal<number, string>[] = [
		Next(21),
		Done(),
		Failed("x"),
		Closed({ by: "receiver" }),
	];

	// When: each is mapped
	const mapped = signals.map((signal) => map(signal, (n) => `${n * 2}`));

	// Then: only the value changed
	assertEquals(
		mapped,
		[Next("42"), Done(), Failed("x"), Closed({ by: "receiver" })],
		"map should map only the Next value",
	);
});

Deno.test("map obeys the functor laws", () => {
	// Given: a signal and two functions
	const signal = Next(3);
	const f = (n: number): number => n + 1;
	const g = (n: number): number => n * 10;

	// When: it is mapped by identity, and by a composition

	// Then: identity changes nothing, and composing maps is mapping the composition
	assertEquals(
		map(signal, (n) => n),
		signal,
		"mapping by identity should change nothing",
	);

	assertEquals(
		map(map(signal, f), g),
		map(signal, (n) => g(f(n))),
		"mapping twice should be mapping the composition",
	);
});

import { Enum } from "@sekhmet/enum/core/mini";
import { Option, Some } from "@sekhmet/enum/option";
import { Poll, Ready } from "@sekhmet/enum/poll";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { all, resolved, Vow, vowWithResolver } from "./mod.ts";

Deno.test("Vow methods chain on main constructors", () => {
	// Given: a resolved price and a pending quantity
	const { vow: quantity, resolve: setQuantity } = vowWithResolver<number>();
	const seen: number[] = [];

	// When: chaining a total off them and resolving the quantity
	resolved(5)
		.map((price) => price + 1)
		.zipWith(quantity, (price, count) => price * count)
		.map((total) => seen.push(total));
	setQuantity(3);

	// Then: every step ran, synchronously inside setQuantity
	assertEquals(seen, [18]);
});

Deno.test("main Vow is an instance of mini Vow and mini Enum", () => {
	// Given: a main vow
	const vow = resolved(1);

	// When: checking it against the mini classes
	const classes = [
		vow instanceof Vow,
		vow instanceof mini.Vow,
		vow instanceof Enum,
	];

	// Then: it is all of them, so mini functions accept it
	assertEquals(classes, [true, true, true]);

	assertEquals(
		mini.value(mini.map(vow, (n) => n + 1)),
		mini.value(resolved(2)),
	);
});

Deno.test("Vow constructors and new Vow return main vows", () => {
	// Given: each way to make a vow in main
	const made = [
		resolved(1),
		vowWithResolver<number>().vow,
		all([resolved(1), resolved(2)]),
		new Vow<number>((resolve) => resolve(1)),
	];

	// When: checking their class
	const main = made.map((vow) => vow instanceof Vow);

	// Then: every one is a main Vow
	assertEquals(main, [true, true, true, true]);
});

Deno.test("Vow methods returning a vow return main vows, even from a mini step", () => {
	// Given: a main vow and a step returning a mini vow
	const vow = resolved(2);
	const step = (n: number): mini.Vow<number> => mini.resolved(n * 10);

	// When: chaining through methods
	const results = [
		vow.map((n) => n + 1),
		vow.andThen(step),
		vow.zip(mini.resolved("x")),
		vow.zipWith(mini.resolved(3), (a, b) => a * b),
	];

	// Then: each is a main Vow
	for (const result of results) assertInstanceOf(result, Vow);

	assertEquals(vow.andThen(step).value(), Some(20));
});

Deno.test("Vow.fromMini views a pending mini vow, resolution and dependents included", () => {
	// Given: a pending mini vow and a main view of it
	const { vow: source, resolve } = mini.vowWithResolver<number>();
	const view = Vow.fromMini(source);
	const seen: number[] = [];

	// When: subscribing through the view, then resolving the mini vow
	view.map((n) => seen.push(n));
	const before = view.isPending();
	resolve(7);

	// Then: the view sees the resolution and its dependent ran inside resolve
	assertEquals(before, true);

	assertEquals(seen, [7]);

	assertEquals(view.value(), Some(7));
});

Deno.test("Vow.fromMini views an already-resolved mini vow", () => {
	// Given: a mini vow resolved before any view of it exists
	const source = mini.resolved(5);
	const seen: number[] = [];

	// When: viewing it as main and chaining off the view
	const view = Vow.fromMini(source);
	const doubled = view.map((n) => n * 2);
	view.map((n) => seen.push(n));

	// Then: the view reads as resolved, and its dependents ran at once
	assertInstanceOf(view, Vow);

	assert(view.isResolved());

	assertEquals(view.value(), Some(5));

	assertEquals(doubled.poll(), Ready(10));

	assertEquals(seen, [5]);
});

Deno.test("Vow.fromMini returns a main vow unchanged", () => {
	// Given: a main vow
	const vow = resolved(1);

	// When: converting it
	const converted = Vow.fromMini(vow);

	// Then: the same instance comes back
	assertStrictEquals(converted, vow);
});

Deno.test("Vow.value and Vow.poll return main Option and Poll", () => {
	// Given: a resolved and a pending vow
	const ready = resolved(42);
	const { vow: pending } = vowWithResolver<number>();

	// When: reading their state now
	const values = [ready.value(), pending.value()];
	const polls = [ready.poll(), pending.poll()];

	// Then: the reads are main enums, so they chain too
	for (const read of values) assertInstanceOf(read, Option);
	for (const read of polls) assertInstanceOf(read, Poll);

	assertEquals(values[0], Some(42));

	assertEquals(polls[0], Ready(42));

	assertEquals(
		values.map((read) => read.unwrapOr(0)),
		[42, 0],
	);
});

Deno.test("Vow predicates narrow a main vow", () => {
	// Given: a vow resolved with a number, typed as a string or a number
	const vow: Vow<string | number> = resolved(42);

	// When: testing it with a type guard
	const isNumber = (v: string | number): v is number => typeof v === "number";

	// Then: it narrows to a resolved Vow<number>
	assert(vow.isResolved());

	assert(!vow.isPending());
	if (vow.isResolvedAnd(isNumber)) {
		const narrowed: Vow<number> = vow;

		assertEquals(narrowed.value(), Some(42));
	} else {
		throw new Error("expected the vow to pass");
	}
});

Deno.test("Vow.wait bridges a main vow to a promise", async () => {
	// Given: a pending main vow
	const { vow, resolve } = vowWithResolver<string>();

	// When: waiting on a mapped vow, then resolving
	const waited = vow.map((text) => text.toUpperCase()).wait();
	resolve("done");

	// Then: the promise fulfils with the mapped value
	assertEquals(await waited, "DONE");
});

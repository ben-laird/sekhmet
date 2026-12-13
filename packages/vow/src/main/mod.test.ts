import * as miniCore from "@sekhmet/enum/core/mini";
import { Option, Some } from "@sekhmet/enum/option";
import { Poll, Ready } from "@sekhmet/enum/poll";
import {
	assert,
	assertEquals,
	assertFalse,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { all, resolved, Vow, vowWithResolver } from "./mod.ts";

Deno.test("Vow methods chain on main constructors", () => {
	// Given: a resolved price and a pending quantity
	/** The price the chain starts from, before a markup of one. */
	const PRICE = 5;

	/** The quantity resolved later. */
	const QUANTITY = 3;

	const { vow: quantity, resolve: setQuantity } = vowWithResolver<number>();
	const seen: number[] = [];

	// When: chaining a total off them and resolving the quantity
	resolved(PRICE)
		.map((price) => price + 1)
		.zipWith(quantity, (price, count) => price * count)
		.map((total) => seen.push(total));
	// {}
	setQuantity(QUANTITY);

	// Then: every step ran, synchronously inside setQuantity
	assertEquals(
		seen,
		[(PRICE + 1) * QUANTITY],
		"every chained step should run inside setQuantity, producing the total",
	);
});

Deno.test("main Vow is an instance of mini Vow and mini Enum", () => {
	// Given: a main vow
	const vow = resolved(1);

	// When: checking it against the mini classes
	const classes = [
		vow instanceof Vow,
		vow instanceof mini.Vow,
		vow instanceof miniCore.Enum,
	];

	// Then: it is all of them, so mini functions accept it
	assertEquals(
		classes,
		[true, true, true],
		"a main vow should be a main Vow, a mini Vow and a mini Enum",
	);

	assertEquals(
		mini.value(mini.map(vow, (n) => n + 1)),
		mini.value(resolved(2)),
		"mini functions should accept a main vow",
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
	assertEquals(
		main,
		[true, true, true, true],
		"resolved, vowWithResolver, all and new Vow should each make a main Vow",
	);
});

Deno.test("Vow methods returning a vow return main vows, even from a mini step", () => {
	// Given: a main vow and a step returning a mini vow
	/** The main vow's value. */
	const VALUE = 2;

	/** What the mini step multiplies by. */
	const FACTOR = 10;

	const vow = resolved(VALUE);
	const step = (n: number): mini.Vow<number> => mini.resolved(n * FACTOR);

	// When: chaining through methods
	const results = [
		vow.map((n) => n + 1),
		vow.andThen(step),
		vow.zip(mini.resolved("x")),
		vow.zipWith(mini.resolved(3), (a, b) => a * b),
	];

	// Then: each is a main Vow
	for (const result of results) {
		assertInstanceOf(
			result,
			Vow,
			"a method returning a vow should return a main Vow",
		);
	}

	assertEquals(
		vow.andThen(step).value(),
		Some(VALUE * FACTOR),
		"andThen through a mini step should still resolve with the step's value",
	);
});

Deno.test("Vow.fromMini views a pending mini vow, resolution and dependents included", () => {
	// Given: a pending mini vow and a main view of it
	/** The value the mini vow is resolved with. */
	const VALUE = 7;

	const { vow: source, resolve } = mini.vowWithResolver<number>();
	const view = Vow.fromMini(source);
	const seen: number[] = [];

	// When: subscribing through the view, then resolving the mini vow
	view.map((n) => seen.push(n));
	const before = view.isPending();
	resolve(VALUE);

	// Then: the view sees the resolution and its dependent ran inside resolve
	assertEquals(before, true, "a view of a pending mini vow should be pending");

	assertEquals(
		seen,
		[VALUE],
		"a dependent added through the view should run when the mini vow resolves",
	);

	assertEquals(
		view.value(),
		Some(VALUE),
		"the view should see the mini vow's resolution",
	);
});

Deno.test("Vow.fromMini views an already-resolved mini vow", () => {
	// Given: a mini vow resolved before any view of it exists
	/** The value the mini vow resolved with. */
	const VALUE = 5;

	const source = mini.resolved(VALUE);
	const seen: number[] = [];

	// When: viewing it as main and chaining off the view
	const view = Vow.fromMini(source);
	const doubled = view.map((n) => n * 2);
	view.map((n) => seen.push(n));

	// Then: the view reads as resolved, and its dependents ran at once
	assertInstanceOf(view, Vow, "fromMini should return a main Vow");

	assert(view.isResolved(), "a view of a resolved mini vow should be resolved");

	assertEquals(
		view.value(),
		Some(VALUE),
		"the view should read the mini vow's value",
	);

	assertEquals(
		doubled.poll(),
		Ready(VALUE * 2),
		"a vow mapped off the view should be ready at once",
	);

	assertEquals(
		seen,
		[VALUE],
		"a dependent of the view should run at once with the value",
	);
});

Deno.test("Vow.fromMini returns a main vow unchanged", () => {
	// Given: a main vow
	const vow = resolved(1);

	// When: converting it
	const converted = Vow.fromMini(vow);

	// Then: the same instance comes back
	assertStrictEquals(
		converted,
		vow,
		"fromMini of a main vow should return that very vow",
	);
});

Deno.test("Vow.value and Vow.poll return main Option and Poll", () => {
	// Given: a resolved and a pending vow
	/** The resolved vow's value. */
	const VALUE = 42;

	const ready = resolved(VALUE);
	const { vow: pending } = vowWithResolver<number>();

	// When: reading their state now
	const values = [ready.value(), pending.value()];
	const polls = [ready.poll(), pending.poll()];

	// Then: the reads are main enums, so they chain too
	for (const read of values) {
		assertInstanceOf(read, Option, "value() should return a main Option");
	}
	for (const read of polls) {
		assertInstanceOf(read, Poll, "poll() should return a main Poll");
	}

	assertEquals(
		values[0],
		Some(VALUE),
		"a resolved vow's value() should be Some of its value",
	);

	assertEquals(
		polls[0],
		Ready(VALUE),
		"a resolved vow's poll() should be Ready with its value",
	);

	assertEquals(
		values.map((read) => read.unwrapOr(0)),
		[VALUE, 0],
		"the Options should chain as main values, the pending one falling back",
	);
});

Deno.test("isPending() doesn't narrow a main vow, so a match needs a Resolved arm", () => {
	// Given: a main vow found pending
	/** What the Pending arm answers. */
	const WAITING = "waiting";

	/** The value the vow resolves with. */
	const READY = "ready";

	const { vow, resolve } = vowWithResolver<string>();

	assert(vow.isPending(), "a deferred vow should be pending before resolve");

	// When: resolving it after that check, then matching it
	resolve(READY);
	const state = miniCore.match(vow)({
		Pending: () => WAITING,
		Resolved: (value) => value,
	});

	// Then: the Resolved arm runs, and leaving it out is a type error
	assertEquals(state, READY, "a vow resolved since should match Resolved");

	assertThrows(
		() => {
			// @ts-expect-error: isPending doesn't narrow, so Resolved is required
			miniCore.match(vow)({ Pending: () => WAITING });
		},
		TypeError,
		"",
		"a match without the Resolved arm should have no arm to run",
	);
});

Deno.test("isResolved() and isResolvedAnd() narrow a main vow", () => {
	// Given: a vow resolved with a number, typed as a string or a number
	/** The number the vow resolves with. */
	const NUMBER = 42;

	const vow: Vow<string | number> = resolved(NUMBER);

	// When: testing it with a type guard
	const isNumber = (v: string | number): v is number => typeof v === "number";

	// Then: it narrows to a resolved Vow<number>
	assert(vow.isResolved(), "a resolved vow should be resolved");

	assertFalse(vow.isPending(), "a resolved vow should not be pending");
	if (vow.isResolvedAnd(isNumber)) {
		const narrowed: Vow<number> = vow;

		assertEquals(
			narrowed.value(),
			Some(NUMBER),
			"the vow narrowed to Vow<number> should read its number",
		);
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

	// Then: the promise fulfills with the mapped value
	assertEquals(
		await waited,
		"DONE",
		"the promise should fulfill with the mapped value once the vow resolves",
	);
});

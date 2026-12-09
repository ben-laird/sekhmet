/** The main Signal: a mini one with methods, handing out main values. */

import * as core from "@sekhmet/enum/core/mini";
import { Option } from "@sekhmet/enum/option";
import type { Result } from "@sekhmet/enum/result";
import { Ok, Outcome, Panicked } from "@sekhmet/panic/outcome";
import * as miniOutcome from "@sekhmet/panic/outcome/mini";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Done, type Ending } from "@/src/ending/main/mod.ts";
import type * as miniEnding from "@/src/ending/mini/mod.ts";
import * as mini from "../mini/mod.ts";
import { Ended, Next, Signal } from "./mod.ts";

Deno.test("main Signal is a mini one, and fromMini views a mini one", () => {
	// Given: a mini signal ending with a mini outcome, its main view, and a main signal
	const view = Signal.fromMini(mini.Ended(miniOutcome.Panicked("bug")));
	const main = Next(1);

	// When: the view's outcome is read
	const outcome = view.unwrapEnded();

	// Then: the view is main and holds a main Outcome; a main signal views as itself
	assertInstanceOf(view, Signal, "a view should be main");

	assertInstanceOf(outcome, Outcome, "the view's outcome should be main");

	assertInstanceOf(main, mini.Signal, "a main signal should be mini");

	assertStrictEquals(
		Signal.fromMini<number, Ending>(main),
		main,
		"fromMini should return a main signal as itself",
	);
});

Deno.test("main Signal methods read it and return main values", () => {
	/** The value the Next signal holds; doubled by the mapping. */
	const VALUE = 21;

	// Given: a value and an end
	const next = Next(VALUE);
	const end = Ended(Ok(Done()));

	// When: each is mapped and read
	const doubled = next.map((n) => n * 2);
	const read = end.ended();

	// Then: map returns a main Signal, and ended a main Option of a main Outcome
	assertInstanceOf(doubled, Signal, "map should hand out a main Signal");

	assertEquals(doubled.unwrap(), VALUE * 2, "map should map the value");

	assertInstanceOf(read, Option, "ended should hand out a main Option");

	assertEquals(
		read.unwrap().unwrap().isDone(),
		true,
		"the outcome should hold the Ending",
	);
});

Deno.test("main Signal matches with a method", () => {
	// Given: a value, an end and a panic
	const signals = [
		Next(1),
		Ended<number>(Ok(Done())),
		Ended<number>(Panicked("bug")),
	];

	// When: each is matched
	const described = signals.map((signal) => {
		return core.match(signal)({
			Next: (value) => `next ${value}`,
			Ended: (outcome) => (outcome.isPanicked() ? "bug" : "ended"),
		});
	});

	// Then: each ran its own arm, with a main Outcome in Ended's
	assertEquals(
		described,
		["next 1", "ended", "bug"],
		"match should run each signal's own arm",
	);
});

/** A value of an object type, the payload most streams carry. */
type Hit = { readonly id: string };

/** The id of the hit these tests send. */
const HIT_ID = "x";

Deno.test("a mini function infers an object payload from a main Signal", () => {
	// Given: main signals whose value is an object
	const next: Signal<Hit> = Next({ id: HIT_ID });
	const end: Signal<Hit> = Ended(Ok(Done()));

	// When: mini functions read them with no type arguments
	const id = mini.unwrap(mini.map(next, (hit) => hit.id));
	const seen: string[] = [];
	const inspected = mini.inspect(next, (hit) => void seen.push(hit.id));
	const fallback = mini.unwrapOr(end, { id: "" });
	const outcome = mini.unwrapEnded(end);

	// Then: the value is a Hit and the end an Ending, in the types and at runtime
	assertType<IsExact<typeof inspected, mini.Signal<Hit, Ending>>>(true);

	assertType<IsExact<typeof outcome, miniOutcome.Outcome<Ending>>>(true);

	assertEquals(id, HIT_ID, "map and unwrap should read the hit's id");

	assertEquals(seen, [HIT_ID], "inspect should see the hit");

	assertEquals(fallback, { id: "" }, "unwrapOr should give the fallback");

	assertEquals(mini.isNext(next), true, "isNext should hold for Next");

	if (mini.isEnded(end)) {
		// Narrowed by mini's predicate, it still has main's methods
		assertEquals(end.unwrapEnded().isOk(), true, "the end should be Ok");
	}

	assertEquals(
		mini.isNextAnd(next, (hit) => hit.id === HIT_ID),
		true,
		"isNextAnd should test the hit",
	);
});

Deno.test("a mini function still infers a number payload from a main Signal", () => {
	// Given: a main signal whose value is a number
	const next: Signal<number> = Next(1);

	// When: a mini function maps it with no type arguments
	const doubled = mini.map(next, (n) => n * 2);

	// Then: the value is a number, as before
	assertType<IsExact<typeof doubled, mini.Signal<number, Ending>>>(true);

	assertEquals(mini.unwrap(doubled), 2, "map should double the value");
});

Deno.test("SignalValue and SignalEnd read a main Signal's types", () => {
	// Given: a main signal type whose end is failFast's, a Result
	type Failing = Signal<Hit, Result<Ending, string>>;

	// When: its value and end types are read
	type Value = mini.SignalValue<Failing>;
	type End = mini.SignalEnd<Failing>;

	// Then: they are the Hit and the Result, not the Outcome around it
	assertType<IsExact<Value, Hit>>(true);

	assertType<IsExact<End, Result<Ending, string>>>(true);

	assertType<IsExact<mini.SignalEnd<mini.Signal<Hit>>, miniEnding.Ending>>(
		true,
	);
});

Deno.test("explicit type arguments and generic signals still pick T and R", () => {
	// Given: a main signal of an object payload, and a reader generic in T
	const next: Signal<Hit> = Next({ id: HIT_ID });
	const read = <T>(signal: mini.Signal<T>): T => mini.unwrap(signal);

	// When: a mini function is given its type arguments, and the reader reads a mini signal
	const id = mini.unwrap(mini.map<Hit, Ending, string>(next, (hit) => hit.id));
	const hit = read(mini.Next<Hit>({ id: HIT_ID }));

	// Then: both read the hit
	assertType<IsExact<typeof hit, Hit>>(true);

	assertEquals(id, HIT_ID, "explicit type arguments should map the hit");

	assertEquals(hit, { id: HIT_ID }, "a generic reader should read the hit");
});

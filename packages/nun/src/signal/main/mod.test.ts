/** The main Signal: a mini one with methods, handing out main values. */

import * as core from "@sekhmet/enum/core/mini";
import { Option } from "@sekhmet/enum/option";
import { Ok, Outcome, Panicked } from "@sekhmet/panic/outcome";
import * as miniOutcome from "@sekhmet/panic/outcome/mini";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { Done, type Ending } from "@/src/ending/main/mod.ts";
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

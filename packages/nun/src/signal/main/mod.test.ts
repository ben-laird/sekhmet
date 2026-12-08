/** The main Signal: a mini one with methods, handing out main values. */

import { Option } from "@sekhmet/enum/option";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Closed, Done, Failed, Next, Signal } from "./mod.ts";

Deno.test("main Signal is a mini one, and fromMini views a mini one", () => {
	// Given: a mini signal, its main view, and a main signal
	const miniSignal = mini.Next(1);
	const view = Signal.fromMini(miniSignal);
	const main = Done<number>();

	// When: the view is read
	const viewIsNext = view.isNext();

	// Then: both are main and mini, and a main signal views as itself
	assertInstanceOf(view, Signal, "a view should be main");

	assertInstanceOf(main, mini.Signal, "a main signal should be mini");

	assertEquals(viewIsNext, true, "the view should read the mini variant");

	assertStrictEquals(
		Signal.fromMini(main),
		main,
		"fromMini should return a main signal as itself",
	);
});

Deno.test("main Signal methods read it and return main values", () => {
	/** The value the Next signal holds; doubled by the mapping. */
	const VALUE = 21;

	// Given: one main signal of each kind
	const signals: Signal<number, string>[] = [
		Next(VALUE),
		Done(),
		Failed("x"),
		Closed({ by: "sender" }),
	];

	// When: each is mapped and read
	const mapped = signals.map((signal) => signal.map((n) => n * 2));
	const closings = signals.map((signal) => signal.closed());

	// Then: map returns main signals, and the accessors main Options
	assertInstanceOf(mapped[0], Signal, "map should hand out a main Signal");

	assertEquals(
		mapped[0]?.unwrapNext(),
		VALUE * 2,
		"map should map the Next value",
	);

	assertEquals(
		signals.map((signal) => signal.isTerminal()),
		[false, true, true, true],
		"every variant but Next should be a terminal",
	);

	for (const closing of closings) {
		assertInstanceOf(closing, Option, "closed should hand out a main Option");
	}

	assertEquals(
		closings[3]?.unwrap(),
		{ by: "sender" },
		"closed should read Closed's payload",
	);
});

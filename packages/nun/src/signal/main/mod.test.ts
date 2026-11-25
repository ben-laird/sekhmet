/** The main Signal. */

import { unionKinds } from "@sekhmet/enum/core/mini";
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

	// When: each is checked against both classes
	// Then: both are main and mini, and a main signal views as itself
	assertInstanceOf(view, Signal);
	assertInstanceOf(main, mini.Signal);
	assertEquals(unionKinds(view), "Next");
	assertStrictEquals(Signal.fromMini(main), main);
});

Deno.test("main Signal methods read it and return main values", () => {
	// Given: one main signal of each kind
	const signals: Signal<number, string>[] = [
		Next(21),
		Done(),
		Failed("x"),
		Closed({ by: "sender" }),
	];

	// When: each is mapped and read
	const mapped = signals.map((signal) => signal.map((n) => n * 2));
	const closings = signals.map((signal) => signal.closed());

	// Then: map returns main signals, and the accessors main Options
	assertInstanceOf(mapped[0], Signal);
	assertEquals(mapped[0]?.unwrapNext(), 42);
	assertEquals(
		signals.map((signal) => signal.isTerminal()),
		[false, true, true, true],
	);
	for (const closing of closings) {
		assertInstanceOf(closing, Option);
	}
	assertEquals(closings[3]?.unwrap(), { by: "sender" });
});

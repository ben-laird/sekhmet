/** The main EffectEnd: a mini one with methods, handing out main values. */

import { Option } from "@sekhmet/enum/option";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Disposed, EffectEnd, Panicked } from "./mod.ts";

/** The payload a panicking effect ends with. */
const BOOM = "boom";

Deno.test("main EffectEnd is a mini one, and fromMini views a mini one", () => {
	// Given: a mini end, its main view, and a main end
	const view = EffectEnd.fromMini(mini.Panicked(BOOM));
	const main = Disposed();

	// When: the view is read
	const viewIsPanicked = view.isPanicked();

	// Then: both are main and mini, and a main end views as itself
	assertInstanceOf(view, EffectEnd, "a view should be main");

	assertInstanceOf(main, mini.EffectEnd, "a main end should be mini");

	assertEquals(viewIsPanicked, true, "the view should read the mini variant");

	assertStrictEquals(
		EffectEnd.fromMini(main),
		main,
		"fromMini should return a main end as itself",
	);
});

Deno.test("main EffectEnd reads with methods, handing out main Options", () => {
	// Given: a Panicked end
	const crashed = Panicked(BOOM);

	// When: it is read
	const read = crashed.panicked();

	// Then: the accessor hands out a main Option of the payload
	assertInstanceOf(read, Option, "panicked should hand out a main Option");

	assertEquals(read.unwrap(), BOOM, "panicked should read the payload");

	assertEquals(
		crashed.unwrapPanicked(),
		BOOM,
		"unwrapPanicked should take the payload",
	);
});

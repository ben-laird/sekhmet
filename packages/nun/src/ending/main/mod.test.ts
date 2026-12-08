/** The main Ending: a mini one with methods, handing out main values. */

import * as core from "@sekhmet/enum/core/mini";
import { Option } from "@sekhmet/enum/option";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Closed, Done, Ending } from "./mod.ts";

Deno.test("main Ending is a mini one, and fromMini views a mini one", () => {
	// Given: a mini ending, its main view, and a main ending
	const view = Ending.fromMini(mini.Done());
	const main = Closed({ by: "sender" });

	// When: the view is read
	const viewIsDone = view.isDone();

	// Then: both are main and mini, and a main ending views as itself
	assertInstanceOf(view, Ending, "a view should be main");

	assertInstanceOf(main, mini.Ending, "a main ending should be mini");

	assertEquals(viewIsDone, true, "the view should read the mini variant");

	assertStrictEquals(
		Ending.fromMini(main),
		main,
		"fromMini should return a main ending as itself",
	);
});

Deno.test("main Ending reads with methods and matches", () => {
	// Given: a Done and a Closed
	const endings = [Done(), Closed({ by: "receiver" })];

	// When: each is read and matched
	const closings = endings.map((ending) => ending.closed());
	const described = endings.map((ending) => {
		return core.match(ending)({
			Done: () => "done",
			Closed: ({ by }) => `closed by ${by}`,
		});
	});

	// Then: closed hands out main Options, and match runs each arm
	for (const closing of closings) {
		assertInstanceOf(closing, Option, "closed should hand out a main Option");
	}

	assertEquals(
		described,
		["done", "closed by receiver"],
		"match should run each ending's own arm",
	);
});

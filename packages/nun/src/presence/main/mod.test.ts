/** The main Presence: a mini one with methods, handing out main values. */

import { Option } from "@sekhmet/enum/option";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Joined, Left, Presence } from "./mod.ts";

/** The count after the first observer attaches. */
const ONE = { count: 1 };

Deno.test("main Presence is a mini one, and fromMini views a mini one", () => {
	// Given: a mini presence, its main view, and a main presence
	const view = Presence.fromMini(mini.Joined(ONE));
	const main = Left({ count: 0 });

	// When: the view is read
	const viewIsJoined = view.isJoined();

	// Then: both are main and mini, and a main presence views as itself
	assertInstanceOf(view, Presence, "a view should be main");

	assertInstanceOf(main, mini.Presence, "a main presence should be mini");

	assertEquals(viewIsJoined, true, "the view should read the mini variant");

	assertStrictEquals(
		Presence.fromMini(main),
		main,
		"fromMini should return a main presence as itself",
	);
});

Deno.test("main Presence reads with methods, handing out main Options", () => {
	// Given: a Joined
	const arrived = Joined(ONE);

	// When: it is read
	const read = arrived.joined();

	// Then: the accessor hands out a main Option, and count reads the headcount
	assertInstanceOf(read, Option, "joined should hand out a main Option");

	assertEquals(read.unwrap(), ONE, "joined should read the headcount");

	assertEquals(arrived.count(), ONE.count, "count should read the headcount");
});

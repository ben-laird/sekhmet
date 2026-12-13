/** The main `RollbackReason`: a mini one with methods, handing out main values. */

import { Option } from "@sekhmet/enum/option";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Aborted, Panicked, RollbackReason } from "./mod.ts";

Deno.test("main RollbackReason is a mini one, and fromMini views a mini one", () => {
	/** The error a body returned. */
	const ERR = "overdrawn";

	// Given: a mini reason, its main view, and a main reason
	const view = RollbackReason.fromMini(mini.Aborted(ERR));
	const main = Panicked("boom");

	// When: the view is read
	const viewIsAborted = view.isAborted();

	// Then: both are main and mini, and a main reason views as itself
	assertInstanceOf(view, RollbackReason, "a view should be main");

	assertInstanceOf(main, mini.RollbackReason, "a main reason should be mini");

	assertEquals(viewIsAborted, true, "the view should read the mini variant");

	assertStrictEquals(
		RollbackReason.fromMini(main),
		main,
		"fromMini should return a main reason as itself",
	);
});

Deno.test("main RollbackReason reads with methods, handing out main Options", () => {
	/** The error a body returned. */
	const ERR = "overdrawn";

	// Given: an Aborted
	const reason = Aborted(ERR);

	// When: it is read
	const read = reason.aborted();

	// Then: the accessor hands out a main Option holding the error
	assertInstanceOf(read, Option, "aborted should hand out a main Option");

	assertEquals(read.unwrap(), ERR, "aborted should read the error");

	assertEquals(reason.panicked().isNone(), true, "panicked should be None");
});

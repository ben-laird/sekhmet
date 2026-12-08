/** The main SubscriptionStatus: a mini one with methods, handing out main values. */

import * as core from "@sekhmet/enum/core/mini";
import { Option } from "@sekhmet/enum/option";
import { Ok, Outcome } from "@sekhmet/panic/outcome";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { Done } from "@/src/ending/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { Active, Ended, SubscriptionStatus, Unsubscribed } from "./mod.ts";

Deno.test("main SubscriptionStatus is a mini one, and fromMini views a mini one", () => {
	// Given: a mini status, its main view, and a main status
	const view = SubscriptionStatus.fromMini(mini.Active());
	const main = Unsubscribed();

	// When: the view is read
	const viewIsActive = view.isActive();

	// Then: both are main and mini, and a main status views as itself
	assertInstanceOf(view, SubscriptionStatus, "a view should be main");

	assertInstanceOf(
		main,
		mini.SubscriptionStatus,
		"a main status should be mini",
	);

	assertEquals(viewIsActive, true, "the view should read the mini variant");

	assertStrictEquals(
		SubscriptionStatus.fromMini(main),
		main,
		"fromMini should return a main status as itself",
	);
});

Deno.test("main SubscriptionStatus methods read it and return main values", () => {
	// Given: one main status of each kind
	const statuses = [Active(), Ended(Ok(Done())), Unsubscribed()];

	// When: each is read
	const ended = statuses.map((status) => status.ended());

	// Then: ended gives main Options, Some only for Ended, of a main Outcome
	for (const option of ended) {
		assertInstanceOf(option, Option, "ended should hand out a main Option");
	}

	assertEquals(
		ended.map((option) => option.isSome()),
		[false, true, false],
		"ended should be Some only for Ended",
	);

	assertInstanceOf(
		statuses[1]?.unwrapEnded(),
		Outcome,
		"unwrapEnded should take the end's main Outcome",
	);
});

Deno.test("main SubscriptionStatus matches with a method", () => {
	// Given: one main status of each kind
	const statuses = [Active(), Ended(Ok(Done())), Unsubscribed()];

	// When: each is matched
	const described = statuses.map((status) => {
		return core.match(status)({
			Active: () => "active",
			Ended: (outcome) => (outcome.isOk() ? "done" : "ended"),
			Unsubscribed: () => "unsubscribed",
		});
	});

	// Then: each ran its own arm
	assertEquals(
		described,
		["active", "done", "unsubscribed"],
		"match should run each status's own arm",
	);
});

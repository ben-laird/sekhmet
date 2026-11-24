/** The main SubscriptionStatus. */

import { unionKinds } from "@sekhmet/enum/core/mini";
import { Option } from "@sekhmet/enum/option";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { Done } from "@/src/signal/mini/core.ts";
import * as mini from "../mini/mod.ts";
import { Active, Ended, SubscriptionStatus, Unsubscribed } from "./mod.ts";

Deno.test("main SubscriptionStatus is a mini one, and fromMini views a mini one", () => {
	// Given: a mini status, its main view, and a main status
	const view = SubscriptionStatus.fromMini(mini.Active());
	const main = Unsubscribed();

	// When: each is checked against both classes
	// Then: both are main and mini, and a main status views as itself
	assertInstanceOf(view, SubscriptionStatus);
	assertInstanceOf(main, mini.SubscriptionStatus);
	assertEquals(view.isActive(), true);
	assertStrictEquals(SubscriptionStatus.fromMini(main), main);
});

Deno.test("main SubscriptionStatus methods read it and return main values", () => {
	// Given: one main status of each kind
	const statuses = [Active(), Ended(Done()), Unsubscribed()];

	// When: each is read
	const ended = statuses.map((status) => status.ended());

	// Then: ended gives main Options, Some only for Ended
	for (const option of ended) {
		assertInstanceOf(option, Option);
	}
	assertEquals(
		ended.map((option) => option.isSome()),
		[false, true, false],
	);
	assertEquals(unionKinds(statuses[1]?.unwrapEnded() ?? Done()), "Done");
});

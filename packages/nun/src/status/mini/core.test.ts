/**
 * `SubscriptionStatus`: `Active`, `Ended(outcome)` or `Unsubscribed`, with
 * its predicates, accessor, unwraps and match.
 */

import { unionKinds } from "@sekhmet/enum/core/mini";
import { isNone, Some } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic/mini";
import { isPanicked, Ok, Panicked } from "@sekhmet/panic/outcome/mini";
import { assertEquals, assertThrows } from "@std/assert";
import { Done } from "@/src/ending/mini/core.ts";
import { ended } from "./accessors.ts";
import { Active, Ended, SubscriptionStatus, Unsubscribed } from "./core.ts";
import { match } from "./match.ts";
import { isActive, isEnded, isEndedAnd, isUnsubscribed } from "./predicates.ts";
import { expectEnded, unwrapEnded } from "./unwrap.ts";

/** One status of each kind. */
function statuses(): SubscriptionStatus[] {
	return [Active(), Ended(Ok(Done())), Unsubscribed()];
}

Deno.test("each constructor builds its variant of SubscriptionStatus", () => {
	// Given: one status of each kind
	const all = statuses();

	// When: their kinds are read
	const kinds = all.map((status) => unionKinds(status));

	// Then: each is its own kind
	assertEquals(
		kinds,
		["Active", "Ended", "Unsubscribed"],
		"each constructor should build its own variant",
	);

	assertEquals(
		all.every((status) => status instanceof SubscriptionStatus),
		true,
		"each should be a SubscriptionStatus",
	);
});

Deno.test("the predicates hold only for their own variant", () => {
	// Given: one status of each kind
	const all = statuses();

	// When: each predicate tests them all
	const tested = [isActive, isEnded, isUnsubscribed].map((predicate) => {
		return all.map((status) => predicate(status));
	});

	// Then: each holds for exactly its own, and isEndedAnd tests the outcome
	assertEquals(
		tested,
		[
			[true, false, false],
			[false, true, false],
			[false, false, true],
		],
		"each predicate should hold only for its own variant",
	);

	assertEquals(
		isEndedAnd(Ended(Panicked("bug")), isPanicked),
		true,
		"isEndedAnd should test the outcome",
	);
});

Deno.test("ended and the unwraps read the end's outcome", () => {
	// Given: an ended and an active status
	const finished = Ended(Ok(Done()));
	const active = Active();

	// When: they are read
	const read = ended(finished);

	// Then: only Ended holds an outcome
	assertEquals(read, Some(Ok(Done())), "ended should read the outcome");

	assertEquals(isNone(ended(active)), true, "Active holds no outcome");

	assertEquals(unwrapEnded(finished), Ok(Done()), "unwrapEnded takes it");

	assertThrows(
		() => expectEnded(active, "an end"),
		Panic,
		"an end",
		"expectEnded should panic with its message when not Ended",
	);
});

Deno.test("match runs the status's own arm", () => {
	// Given: one status of each kind
	const all = statuses();

	// When: each is matched
	const described = all.map((status) => {
		return match(status)({
			Active: () => "active",
			Ended: () => "ended",
			Unsubscribed: () => "unsubscribed",
		});
	});

	// Then: each ran its own arm
	assertEquals(
		described,
		["active", "ended", "unsubscribed"],
		"match should run each status's own arm",
	);
});

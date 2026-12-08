/**
 * How a `BreakerState` snapshot's accessors read what one kind holds: each
 * is `Some` for its own kind and `None` for the others.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import { closed, halfOpen, open } from "./accessors.ts";
import { Closed, HalfOpen, Open } from "./core.ts";

Deno.test("closed is Some for Closed only", () => {
	/** A closed breaker's count: two failures in a row, in the first era. */
	const COUNT = { failures: 2, era: 0 };

	// Given: a Closed value and another
	const held = Closed(COUNT);
	const other = Open(1_000);

	// When: each is read for its count
	const some = closed(held);
	const none = closed(other);

	// Then: only the Closed value has it
	assertEquals(unwrap(some), COUNT, "a Closed snapshot should give its count");

	assert(isNone(none), "an Open snapshot should have no count");
});

Deno.test("open is Some for Open only", () => {
	/** When the breaker opened, by its clock. */
	const SINCE = 1_000;

	// Given: an Open value and another
	const held = Open(SINCE);
	const other = HalfOpen(1);

	// When: each is read for its time it opened
	const some = open(held);
	const none = open(other);

	// Then: only the Open value has it
	assertEquals(
		unwrap(some),
		SINCE,
		"an Open snapshot should give the time it opened",
	);

	assert(isNone(none), "a HalfOpen snapshot should have no opening time");
});

Deno.test("halfOpen is Some for HalfOpen only", () => {
	// Given: a HalfOpen value and another
	const held = HalfOpen(1);
	const other = Open(1_000);

	// When: each is read for its trials in flight
	const some = halfOpen(held);
	const none = halfOpen(other);

	// Then: only the HalfOpen value has it
	assertEquals(
		unwrap(some),
		1,
		"a HalfOpen snapshot should give its trials in flight",
	);

	assert(isNone(none), "an Open snapshot should have no trials");
});

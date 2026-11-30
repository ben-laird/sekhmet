import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import { count, since, trials } from "./accessors.ts";
import { Closed, HalfOpen, Open } from "./core.ts";

Deno.test("count is Some for Closed only", () => {
	// Given: a Closed value and another
	const held = Closed({ failures: 2, era: 0 });
	const other = Open(1_000);

	// When: each is read for its count
	const some = count(held);
	const none = count(other);

	// Then: only the Closed value has it
	assertEquals(unwrap(some), { failures: 2, era: 0 });

	assert(isNone(none));
});

Deno.test("since is Some for Open only", () => {
	// Given: an Open value and another
	const held = Open(1_000);
	const other = HalfOpen(1);

	// When: each is read for its time it opened
	const some = since(held);
	const none = since(other);

	// Then: only the Open value has it
	assertEquals(unwrap(some), 1_000);

	assert(isNone(none));
});

Deno.test("trials is Some for HalfOpen only", () => {
	// Given: a HalfOpen value and another
	const held = HalfOpen(1);
	const other = Open(1_000);

	// When: each is read for its trials in flight
	const some = trials(held);
	const none = trials(other);

	// Then: only the HalfOpen value has it
	assertEquals(unwrap(some), 1);

	assert(isNone(none));
});

import { match, union } from "@sekhmet/enum/core/mini";
import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { Lifetime } from "@sekhmet/lifetime";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
	unreachable,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as TestSubject from "@/src/acquisition/mini/mod.ts";
import type { Permit } from "@/src/permit.ts";

function permit(): Permit<string> {
	return new Lifetime<undefined, string>({
		value: undefined,
		panics: definePanicRuntime(),
	});
}

Deno.test("isAcquired and isCancelled are complementary", async (t) => {
	const cases: [string, TestSubject.Acquisition<string, string>, boolean][] = [
		["Acquired", TestSubject.Acquired(permit()), true],
		["Cancelled", TestSubject.Cancelled("timed out"), false],
	];
	for (const [label, acquisition, acquired] of cases) {
		await t.step(label, () => {
			// Given: an acquisition of a known variant
			// When: checking both predicates
			// Then: exactly one holds
			assertEquals(TestSubject.isAcquired(acquisition), acquired);
			assertEquals(TestSubject.isCancelled(acquisition), !acquired);
		});
	}
});

Deno.test("isAcquired narrows to the permit and drops the reason", () => {
	// Given: an acquisition typed as either variant
	const held = permit();
	const acquisition: TestSubject.Acquisition<string, string> =
		TestSubject.Acquired(held);

	// When: guarding it with isAcquired
	if (TestSubject.isAcquired(acquisition)) {
		// Then: only the Acquired arm is needed, and it fits any reason
		const value = match(acquisition)({ Acquired: (p) => p });
		const other: TestSubject.Acquisition<string, number> = acquisition;
		assertType<IsExact<typeof value, Permit<string>>>(true);
		assertStrictEquals(value, held);
		assertStrictEquals(union(other), held);
	} else {
		unreachable();
	}
});

Deno.test("the accessors read each variant as an Option", () => {
	// Given: one acquisition of each variant
	const held = permit();
	const acquired = TestSubject.Acquired<string, string>(held);
	const cancelled = TestSubject.Cancelled<string, string>("timed out");

	// When: reading them
	// Then: each accessor is Some only for its own variant
	assertStrictEquals(unwrap(TestSubject.acquired(acquired)), held);
	assert(isNone(TestSubject.cancelled(acquired)));
	assertEquals(unwrap(TestSubject.cancelled(cancelled)), "timed out");
	assert(isNone(TestSubject.acquired(cancelled)));
});

Deno.test("expectAcquired returns the permit, or panics with the message", () => {
	// Given: one acquisition of each variant
	const held = permit();
	const cancelled = TestSubject.Cancelled<string, string>("timed out");

	// When: unwrapping them
	// Then: the permit comes back, and a cancelled wait panics with its cause
	assertStrictEquals(
		TestSubject.unwrapAcquired(TestSubject.Acquired(held)),
		held,
	);
	const thrown = assertThrows(() => {
		TestSubject.expectAcquired(cancelled, "no signal was given");
	});
	assert(thrown instanceof Panic);
	assertEquals(thrown.message, "no signal was given");
	assertStrictEquals(thrown.cause, cancelled);
	assertThrows(() => TestSubject.unwrapAcquired(cancelled), Panic);
});

Deno.test("an unguarded acquisition needs both arms", () => {
	// Given: an acquisition typed as either variant
	const acquisition: TestSubject.Acquisition<string, string> =
		TestSubject.Cancelled("timed out");

	// When: matching it with only the Cancelled arm
	// @ts-expect-error: the Acquired arm is missing
	const reason = match(acquisition)({ Cancelled: (r: string) => r });

	// Then: the match is rejected at compile time
	assertEquals(reason, "timed out");
});

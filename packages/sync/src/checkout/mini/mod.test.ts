import { match, union } from "@sekhmet/enum/core/mini";
import { isNone, isSome, unwrap } from "@sekhmet/enum/option/mini";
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
import * as TestSubject from "@/src/checkout/mini/mod.ts";

type Checkout = TestSubject.Checkout<string, string, string>;

function guard(): Lifetime<string, string> {
	return new Lifetime<string, string>({
		value: "conn",
		panics: definePanicRuntime(),
	});
}

const KINDS = ["CheckedOut", "Cancelled", "Refused", "Panicked"] as const;

function each(): readonly [(typeof KINDS)[number], Checkout][] {
	return [
		["CheckedOut", TestSubject.CheckedOut(guard())],
		["Cancelled", TestSubject.Cancelled("timed out")],
		["Refused", TestSubject.Refused("shutdown")],
		["Panicked", TestSubject.Panicked("boom")],
	];
}

Deno.test("exactly one predicate and one accessor hold per variant", async (t) => {
	for (const [kind, checkout] of each()) {
		await t.step(kind, () => {
			// Given: a checkout of a known variant
			// When: checking every predicate and accessor
			const predicates = {
				CheckedOut: TestSubject.isCheckedOut(checkout),
				Cancelled: TestSubject.isCancelled(checkout),
				Refused: TestSubject.isRefused(checkout),
				Panicked: TestSubject.isPanicked(checkout),
			};
			const accessors = {
				CheckedOut: isSome(TestSubject.checkedOut(checkout)),
				Cancelled: isSome(TestSubject.cancelled(checkout)),
				Refused: isSome(TestSubject.refused(checkout)),
				Panicked: isSome(TestSubject.panicked(checkout)),
			};

			// Then: only its own variant's hold
			for (const other of KINDS) {
				assertEquals(predicates[other], other === kind, other);
				assertEquals(accessors[other], other === kind, other);
			}
		});
	}
});

Deno.test("the accessors read each variant's value", () => {
	// Given: one checkout of each variant
	const held = guard();

	// When: reading them
	// Then: each value comes back
	assertStrictEquals(
		unwrap(TestSubject.checkedOut(TestSubject.CheckedOut(held))),
		held,
	);
	assertEquals(unwrap(TestSubject.cancelled(TestSubject.Cancelled("t"))), "t");
	assertEquals(unwrap(TestSubject.refused(TestSubject.Refused("s"))), "s");
	assertEquals(unwrap(TestSubject.panicked(TestSubject.Panicked("p"))), "p");
	assert(isNone(TestSubject.refused(TestSubject.Panicked("p"))));
});

Deno.test("isRefused narrows to the pool's cause", () => {
	// Given: a checkout typed as any variant
	const checkout: Checkout = TestSubject.Refused("shutdown");

	// When: guarding it with isRefused
	if (TestSubject.isRefused(checkout)) {
		// Then: only the Refused arm is needed, and it fits any resource and reason
		const cause = match(checkout)({ Refused: (c) => c });
		const other: TestSubject.Checkout<number, string, boolean> = checkout;
		assertType<IsExact<typeof cause, string>>(true);
		assertEquals(cause, "shutdown");
		assertEquals(union(other), "shutdown");
	} else {
		unreachable();
	}
});

Deno.test("expectCheckedOut returns the guard, resumes a panic, or panics", () => {
	// Given: one checkout of each variant
	const held = guard();
	const payload = new RangeError("bad port");
	const refused = TestSubject.Refused<string, string, string>("shutdown");

	// When: unwrapping them
	// Then: the guard comes back
	assertStrictEquals(
		TestSubject.unwrapCheckedOut(TestSubject.CheckedOut(held)),
		held,
	);
	// Then: a Panicked checkout throws its payload again, unchanged
	const resumed = assertThrows(() => {
		TestSubject.expectCheckedOut(TestSubject.Panicked(payload), "connects");
	});
	assertStrictEquals(resumed, payload);
	// Then: Refused and Cancelled panic with the message and the checkout
	const thrown = assertThrows(() => {
		TestSubject.expectCheckedOut(refused, "the pool is open");
	});
	assert(thrown instanceof Panic);
	assertEquals(thrown.message, "the pool is open");
	assertStrictEquals(thrown.cause, refused);
	assertThrows(
		() => TestSubject.unwrapCheckedOut(TestSubject.Cancelled("t")),
		Panic,
	);
});

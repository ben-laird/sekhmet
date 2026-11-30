import { match, union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals, assertFalse, assertThrows } from "@std/assert";
import type { Vow } from "@/src/mini/core.ts";
import { resolved, vowWithResolver } from "@/src/mini/impl.ts";
import { isPending, isResolved, isResolvedAnd } from "@/src/mini/predicates.ts";

Deno.test("isResolved() narrows a resolved vow to its value", () => {
	// Given: a resolved vow
	/** The value the vow resolves with. */
	const READY = "ready";

	const vow = resolved(READY);

	// When: testing it
	const resolvedNow = isResolved(vow);

	// Then: it is resolved, and the narrowed vow's value reads as the value type
	assert(resolvedNow, "a vow made by resolved() should be resolved");
	if (isResolved(vow)) {
		const read: string = union(vow);

		assertEquals(
			read,
			READY,
			"the narrowed vow should hold the value it resolved with",
		);
	}
});

Deno.test("isResolved() and isPending() track a deferred vow", () => {
	// Given: a deferred vow
	const { vow, resolve } = vowWithResolver<number>();

	// When: testing it before and after resolving
	const before = [isPending(vow), isResolved(vow)];
	resolve(1);
	const after = [isPending(vow), isResolved(vow)];

	// Then: the two are complementary, and flip once on resolution
	assertEquals(
		before,
		[true, false],
		"a deferred vow should be pending and not resolved before resolve",
	);

	assertEquals(
		after,
		[false, true],
		"once resolved, the vow should be resolved and no longer pending",
	);
});

Deno.test("isPending() doesn't narrow, so a match needs a Resolved arm", () => {
	// Given: a vow found pending
	/** What the Pending arm answers. */
	const WAITING = "waiting";

	/** The value the vow resolves with. */
	const READY = "ready";

	const { vow, resolve } = vowWithResolver<string>();

	assert(isPending(vow), "a deferred vow should be pending before resolve");

	// When: resolving it after that check, then matching it
	resolve(READY);
	const state = match(vow)({
		Pending: () => WAITING,
		Resolved: (value) => value,
	});

	// Then: the Resolved arm runs, and leaving it out is a type error
	assertEquals(state, READY, "a vow resolved since should match Resolved");

	assertThrows(
		() => {
			// @ts-expect-error: isPending doesn't narrow, so Resolved is required
			match(vow)({ Pending: () => WAITING });
		},
		TypeError,
		"",
		"a match without the Resolved arm should have no arm to run",
	);
});

Deno.test("isResolvedAnd() is true only for a resolved vow whose value passes", () => {
	// Given: a passing, a failing and a pending vow
	/** A value the predicate passes. */
	const EVEN = 4;

	/** A value the predicate fails. */
	const ODD = 3;

	const isEven = (n: number) => n % 2 === 0;
	const { vow: pending } = vowWithResolver<number>();

	// When: testing each against the predicate
	const results = [
		isResolvedAnd(resolved(EVEN), isEven),
		isResolvedAnd(resolved(ODD), isEven),
		isResolvedAnd(pending, isEven),
	];

	// Then: only the resolved, passing vow is true
	assertEquals(
		results,
		[true, false, false],
		"only a resolved vow whose value passes should satisfy isResolvedAnd",
	);
});

Deno.test("isResolvedAnd() never calls the predicate on a pending vow", () => {
	// Given: a pending vow and a predicate that records its calls
	const { vow } = vowWithResolver<number>();
	const seen: number[] = [];

	// When: testing the vow
	const passed = isResolvedAnd(vow, (n) => {
		seen.push(n);
		return true;
	});

	// Then: it is false without calling the predicate
	assertFalse(passed, "a pending vow should never satisfy isResolvedAnd");

	assertEquals(
		seen,
		[],
		"the predicate should not run while the vow is pending",
	);
});

Deno.test("isResolvedAnd() with a type guard narrows the value and the vow", () => {
	// Given: a vow resolved with a number, typed as a string or a number
	/** The number the vow resolves with. */
	const NUMBER = 42;

	const vow: Vow<string | number> = resolved(NUMBER);

	// When: testing it with a type guard
	const isNumber = (v: string | number): v is number => typeof v === "number";

	// Then: the narrowed vow reads as a number and is a Vow<number>
	if (isResolvedAnd(vow, isNumber)) {
		const read: number = union(vow);
		const narrowed: Vow<number> = vow;

		assertEquals(
			read,
			NUMBER,
			"the narrowed vow should read its value as a number",
		);

		assertEquals(
			narrowed,
			vow,
			"narrowing should keep the same vow, now typed Vow<number>",
		);
	} else {
		throw new Error("expected the vow to pass");
	}
});

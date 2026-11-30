import { match, union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals, assertFalse } from "@std/assert";
import type { Vow } from "@/src/mini/core.ts";
import { resolved, vowWithResolver } from "@/src/mini/impl.ts";
import { isPending, isResolved, isResolvedAnd } from "@/src/mini/predicates.ts";

Deno.test("isResolved() narrows a resolved vow to its value", () => {
	// Given: a resolved vow
	const vow = resolved("ready");

	// When: testing it
	const resolvedNow = isResolved(vow);

	// Then: it is resolved, and the narrowed vow's value reads as the value type
	assert(resolvedNow);
	if (isResolved(vow)) {
		const read: string = union(vow);

		assertEquals(read, "ready");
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
	assertEquals(before, [true, false]);

	assertEquals(after, [false, true]);
});

Deno.test("isPending() narrows to the Pending variant alone", () => {
	// Given: a pending vow
	const { vow } = vowWithResolver<number>();

	// When: matching it after narrowing with isPending
	const state = isPending(vow)
		? match(vow)({ Pending: () => "waiting" })
		: "resolved";

	// Then: no Resolved arm is needed, and the vow is pending
	assertEquals(state, "waiting");

	assertFalse(isResolved(vow));
});

Deno.test("isResolvedAnd() is true only for a resolved vow whose value passes", () => {
	// Given: a passing, a failing and a pending vow
	const isEven = (n: number) => n % 2 === 0;
	const { vow: pending } = vowWithResolver<number>();

	// When: testing each against the predicate
	const results = [
		isResolvedAnd(resolved(4), isEven),
		isResolvedAnd(resolved(3), isEven),
		isResolvedAnd(pending, isEven),
	];

	// Then: only the resolved, passing vow is true
	assertEquals(results, [true, false, false]);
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
	assertFalse(passed);

	assertEquals(seen, []);
});

Deno.test("isResolvedAnd() with a type guard narrows the value and the vow", () => {
	// Given: a vow resolved with a number, typed as a string or a number
	const vow: Vow<string | number> = resolved(42);

	// When: testing it with a type guard
	const isNumber = (v: string | number): v is number => typeof v === "number";

	// Then: the narrowed vow reads as a number and is a Vow<number>
	if (isResolvedAnd(vow, isNumber)) {
		const read: number = union(vow);
		const narrowed: Vow<number> = vow;

		assertEquals(read, 42);

		assertEquals(narrowed, vow);
	} else {
		throw new Error("expected the vow to pass");
	}
});

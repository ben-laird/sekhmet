/**
 * How a memo is tested for its state: `isUnset`, `isValue` and
 * `isPoisoned` each hold for their own kind alone, and the `…And` forms
 * also test what the memo holds.
 */

import { union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals } from "@std/assert";
import { type Memo, Poisoned, Unset, Value } from "./core.ts";
import {
	isPoisoned,
	isPoisonedAnd,
	isUnset,
	isValue,
	isValueAnd,
} from "./predicates.ts";

/** One memo of each kind, in variant order. */
function oneOfEach(): Memo<number>[] {
	return [Unset(), Value(1), Poisoned("bug")];
}

Deno.test("each predicate holds for its own kind only", () => {
	// Given: one memo of each kind
	const memos = oneOfEach();

	// When: each predicate tests every memo
	const table = [isUnset, isValue, isPoisoned].map((is) => {
		return memos.map((memo) => is(memo));
	});

	// Then: each holds on the diagonal alone
	assertEquals(
		table,
		[
			[true, false, false],
			[false, true, false],
			[false, false, true],
		],
		"each predicate should hold for its own kind and no other",
	);
});

Deno.test("isValue narrows the memo to its value", () => {
	// Given: a memo holding a value, typed as any memo
	/** What the computation returned. */
	const VALUE = 42;

	const memo: Memo<number> = Value(VALUE);

	// When: it's tested with isValue

	// Then: the narrowed memo's value reads directly
	assert(isValue(memo), "a Value memo should pass isValue");

	assertEquals(union(memo), VALUE, "the narrowed memo should hold its value");
});

Deno.test("isValueAnd and isPoisonedAnd also test what the memo holds", () => {
	// Given: a memo holding a value and a poisoned one
	/** What the computation returned. */
	const VALUE = 42;

	/** What the computation threw. */
	const PAYLOAD = "mapping bug";

	const held: Memo<number> = Value(VALUE);
	const poisoned: Memo<number> = Poisoned(PAYLOAD);

	// When: each is tested with a predicate that holds and one that fails

	// Then: the …And form holds only for its kind and a passing predicate
	assert(
		isValueAnd(held, (value) => value === VALUE),
		"isValueAnd should hold when the value passes",
	);

	assert(
		!isValueAnd(held, (value) => value !== VALUE),
		"isValueAnd should fail when the value fails",
	);

	assert(
		!isValueAnd(poisoned, () => true),
		"isValueAnd should fail on a poisoned memo",
	);

	assert(
		isPoisonedAnd(poisoned, (payload) => payload === PAYLOAD),
		"isPoisonedAnd should hold when the payload passes",
	);

	assert(
		!isPoisonedAnd(poisoned, (payload) => payload !== PAYLOAD),
		"isPoisonedAnd should fail when the payload fails",
	);

	assert(
		!isPoisonedAnd(held, () => true),
		"isPoisonedAnd should fail on a memo holding a value",
	);
});

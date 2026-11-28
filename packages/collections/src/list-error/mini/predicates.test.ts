import { union } from "@sekhmet/enum/core/mini";
import { assertEquals, unreachable } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	Full,
	type FullWrite,
	OutOfBounds,
	type OutOfBoundsWrite,
} from "./core.ts";
import {
	isFull,
	isFullAnd,
	isOutOfBounds,
	isOutOfBoundsAnd,
} from "./predicates.ts";

Deno.test("isOutOfBounds() and isFull() test the variant", () => {
	// Given: one error of each variant
	const outOfBounds = OutOfBounds({ index: 1, len: 0, value: "a" });
	const full = Full({ len: 2 ** 32 - 1, value: "a" });

	// When: testing each against both predicates
	const tested = [
		isOutOfBounds(outOfBounds),
		isOutOfBounds(full),
		isFull(full),
		isFull(outOfBounds),
	];

	// Then: each matches only its own variant
	assertEquals(tested, [true, false, true, false]);
});

Deno.test("the predicates narrow the variant", () => {
	// Given: errors of each variant
	const outOfBounds = OutOfBounds({ index: 1, len: 0, value: "a" });
	const full = Full({ len: 2 ** 32 - 1, value: "a" });

	// When: narrowing them
	if (!isOutOfBounds(outOfBounds) || !isFull(full)) unreachable();

	// Then: each payload reads at its own type
	const held = union(outOfBounds);
	const fullHeld = union(full);
	assertType<IsExact<typeof held, OutOfBoundsWrite<string>>>(true);
	assertType<IsExact<typeof fullHeld, FullWrite<string>>>(true);
	assertEquals(held.index, 1);
	assertEquals(fullHeld.len, 2 ** 32 - 1);
});

Deno.test("the …And predicates also test the payload", () => {
	// Given: one error of each variant
	const outOfBounds = OutOfBounds({ index: -1, len: 3, value: "a" });
	const full = Full({ len: 2 ** 32 - 1, value: "b" });

	// When: testing each payload, and the other variant
	const tested = [
		isOutOfBoundsAnd(outOfBounds, ({ index }) => index < 0),
		isOutOfBoundsAnd(outOfBounds, ({ index }) => index > 0),
		isOutOfBoundsAnd(full, () => true),
		isFullAnd(full, ({ value }) => value === "b"),
		isFullAnd(full, ({ value }) => value === "a"),
		isFullAnd(outOfBounds, () => true),
	];

	// Then: each holds only on its variant with a passing payload
	assertEquals(tested, [true, false, false, true, false, false]);
});

import { assertEquals, assertThrows } from "@std/assert";
import { Full, OutOfBounds } from "./core.ts";
import {
	expectFull,
	expectOutOfBounds,
	unwrapFull,
	unwrapFullOr,
	unwrapFullOrElse,
	unwrapOutOfBounds,
	unwrapOutOfBoundsOr,
	unwrapOutOfBoundsOrElse,
} from "./unwrap.ts";

const outOfBoundsWrite = { index: 4, len: 1, value: "a" };
const fullWrite = { len: 2 ** 32 - 1, value: "b" };

Deno.test("expect…() and unwrap…() return their variant's payload", () => {
	// Given: one error of each variant
	const outOfBounds = OutOfBounds(outOfBoundsWrite);
	const full = Full(fullWrite);

	// When: unwrapping each as its own variant
	const read = [
		expectOutOfBounds(outOfBounds, "should be out of bounds"),
		unwrapOutOfBounds(outOfBounds),
		expectFull(full, "should be full"),
		unwrapFull(full),
	];

	// Then: each returns the payload it holds
	assertEquals(read, [
		outOfBoundsWrite,
		outOfBoundsWrite,
		fullWrite,
		fullWrite,
	]);
});

Deno.test("expect…() and unwrap…() panic on the other variant", () => {
	// Given: one error of each variant
	const outOfBounds = OutOfBounds(outOfBoundsWrite);
	const full = Full(fullWrite);

	// When: unwrapping each as the other variant
	// Then: expect… panics with its message, unwrap… with the standard one
	assertThrows(
		() => expectOutOfBounds(full, "a set failed"),
		Error,
		"a set failed",
	);
	assertThrows(
		() => unwrapOutOfBounds(full),
		Error,
		"ListError unwrapOutOfBounds failed!",
	);
	assertThrows(
		() => expectFull(outOfBounds, "a push failed"),
		Error,
		"a push failed",
	);
	assertThrows(
		() => unwrapFull(outOfBounds),
		Error,
		"ListError unwrapFull failed!",
	);
});

Deno.test("unwrap…Or() falls back only on the other variant", () => {
	// Given: one error of each variant, and a fallback for each payload
	const outOfBounds = OutOfBounds(outOfBoundsWrite);
	const full = Full(fullWrite);
	const outOfBoundsFallback = { index: -1, len: 0, value: "?" };
	const fullFallback = { len: 0, value: "?" };

	// When: unwrapping both with each fallback
	const read = [
		unwrapOutOfBoundsOr(outOfBounds, outOfBoundsFallback),
		unwrapOutOfBoundsOr(full, outOfBoundsFallback),
		unwrapFullOr(full, fullFallback),
		unwrapFullOr(outOfBounds, fullFallback),
	];

	// Then: the own payload wins, the fallback fills in for the other
	assertEquals(read, [
		outOfBoundsWrite,
		outOfBoundsFallback,
		fullWrite,
		fullFallback,
	]);
});

Deno.test("unwrap…OrElse() computes the fallback from the other payload", () => {
	// Given: one error of each variant, and counting fallbacks
	const outOfBounds = OutOfBounds(outOfBoundsWrite);
	const full = Full(fullWrite);
	let calls = 0;

	// When: unwrapping both with each computed fallback
	const asOutOfBounds = [outOfBounds, full].map((error) => {
		return unwrapOutOfBoundsOrElse(error, ({ len, value }) => {
			calls += 1;
			return { index: len, len, value };
		});
	});
	const asFull = [full, outOfBounds].map((error) => {
		return unwrapFullOrElse(error, ({ len, value }) => {
			calls += 1;
			return { len, value };
		});
	});

	// Then: the fallback ran once per other variant, from its payload
	assertEquals(asOutOfBounds, [
		outOfBoundsWrite,
		{ index: fullWrite.len, len: fullWrite.len, value: "b" },
	]);
	assertEquals(asFull, [fullWrite, { len: 1, value: "a" }]);
	assertEquals(calls, 2);
});

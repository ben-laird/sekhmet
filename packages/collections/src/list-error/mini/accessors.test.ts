import { None, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { full, outOfBounds, rejectedValue } from "./accessors.ts";
import { Full, OutOfBounds } from "./core.ts";

Deno.test("rejectedValue() hands back the value from either variant", () => {
	// Given: one error of each variant
	const errors = [
		OutOfBounds({ index: 4, len: 1, value: "a" }),
		Full({ len: 2 ** 32 - 1, value: "b" }),
	];

	// When: reading the value each hands back
	const values = errors.map(rejectedValue);

	// Then: each is the value that was not written
	assertEquals(values, ["a", "b"]);
});

Deno.test("outOfBounds() and full() read their variant's payload", () => {
	// Given: one error of each variant
	const outOfBoundsWrite = { index: 4, len: 1, value: "a" };
	const fullWrite = { len: 2 ** 32 - 1, value: "b" };
	const outOfBoundsError = OutOfBounds(outOfBoundsWrite);
	const fullError = Full(fullWrite);

	// When: reading both payloads of both
	const read = [
		outOfBounds(outOfBoundsError),
		outOfBounds(fullError),
		full(fullError),
		full(outOfBoundsError),
	];

	// Then: each is Some on its own variant and None on the other
	assertEquals(read, [Some(outOfBoundsWrite), None(), Some(fullWrite), None()]);
});

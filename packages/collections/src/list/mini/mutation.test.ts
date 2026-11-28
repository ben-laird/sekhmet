import { None, Some } from "@sekhmet/enum/option/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	Full,
	type ListError,
	OutOfBounds,
} from "@/src/list-error/mini/core.ts";
import { fromArray, toArray } from "./convert.ts";
import { LIST_MAX_LEN, List, list } from "./core.ts";
import { pop, push, set, shift } from "./mutation.ts";

Deno.test("push() appends and returns the new element's index", () => {
	// Given: an empty list
	const letters = list<string>();

	// When: pushing two letters
	const indices = [push(letters, "a"), push(letters, "b")];

	// Then: each landed at the next index, in order
	assertEquals(indices, [Ok(0), Ok(1)]);
	assertEquals(toArray(letters), ["a", "b"]);
	assertType<
		IsExact<ReturnType<typeof push<string>>, Result<number, ListError<string>>>
	>(true);
});

Deno.test("push() onto a full list is Err(Full), handing the value back", () => {
	// Given: a (sparse) list at the maximum length
	const items: string[] = [];
	items.length = LIST_MAX_LEN;
	const full = new List<string>({ items });

	// When: pushing one more
	const pushed = push(full, "late");

	// Then: it fails with the value, and the list is unchanged
	assertEquals(pushed, Err(Full({ len: LIST_MAX_LEN, value: "late" })));
	assertEquals(items.length, LIST_MAX_LEN);
});

Deno.test("set() replaces an element and returns the old one", () => {
	// Given: a list of two letters
	const letters = fromArray(["a", "b"]);

	// When: setting index 1
	const replaced = set(letters, { index: 1, value: "B" });

	// Then: the old element comes back, and the list holds the new one
	assertEquals(replaced, Ok("b"));
	assertEquals(toArray(letters), ["a", "B"]);
});

Deno.test("set() never grows the list: other indices are OutOfBounds", () => {
	// Given: a list of two letters
	const letters = fromArray(["a", "b"]);

	// When: setting at the length, below zero and between integers
	const results = [
		set(letters, { index: 2, value: "c" }),
		set(letters, { index: -1, value: "z" }),
		set(letters, { index: 0.5, value: "h" }),
	];

	// Then: each fails with its index, the length and the value, changing nothing
	assertEquals(results, [
		Err(OutOfBounds({ index: 2, len: 2, value: "c" })),
		Err(OutOfBounds({ index: -1, len: 2, value: "z" })),
		Err(OutOfBounds({ index: 0.5, len: 2, value: "h" })),
	]);
	assertEquals(toArray(letters), ["a", "b"]);
});

Deno.test("pop() and shift() take from each end until empty", () => {
	// Given: a list of three
	const numbers = fromArray([1, 2, 3]);

	// When: popping, shifting, then taking once more from each end
	const taken = [pop(numbers), shift(numbers), pop(numbers), shift(numbers)];

	// Then: the ends come off in order, then None
	assertEquals(taken, [Some(3), Some(1), Some(2), None()]);
	assertEquals(pop(numbers), None());
	assertEquals(toArray(numbers), []);
});

Deno.test("pop() of an undefined element is Some(undefined)", () => {
	// Given: a list holding undefined
	const maybe = fromArray<undefined>([undefined]);

	// When: popping twice
	const taken = [pop(maybe), pop(maybe)];

	// Then: the element is Some(undefined), then the list is empty
	assertEquals(taken, [Some(undefined), None()]);
});

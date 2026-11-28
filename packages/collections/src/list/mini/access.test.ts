import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { first, get, isEmpty, last, len } from "./access.ts";
import { fromArray } from "./convert.ts";
import { list } from "./core.ts";

Deno.test("get() reads an index the list has as Some", () => {
	// Given: a list of three letters
	const letters = fromArray(["a", "b", "c"]);

	// When: reading every index
	const read = [get(letters, 0), get(letters, 1), get(letters, 2)];

	// Then: each is Some of its element, typed as an Option
	assertEquals(read, [Some("a"), Some("b"), Some("c")]);
	assertType<IsExact<ReturnType<typeof get<string>>, Option<string>>>(true);
});

Deno.test("get() is None for any index the list doesn't have", () => {
	// Given: a list of two elements
	const numbers = fromArray([10, 20]);

	// When: reading past the end, before the start, and between integers
	const read = [
		get(numbers, 2),
		get(numbers, -1),
		get(numbers, 0.5),
		get(numbers, Number.NaN),
		get(numbers, Number.POSITIVE_INFINITY),
	];

	// Then: every one is None, never undefined
	assertEquals(read, [None(), None(), None(), None(), None()]);
});

Deno.test("get() tells an undefined element from a missing one", () => {
	// Given: a list holding undefined
	const maybe = fromArray<number | undefined>([undefined]);

	// When: reading the element and the index past it
	const present = get(maybe, 0);
	const missing = get(maybe, 1);

	// Then: the element is Some(undefined), the missing index None
	assertEquals(present, Some(undefined));
	assertEquals(missing, None());
});

Deno.test("first() and last() read the ends, or None when empty", () => {
	// Given: a list of three and an empty list
	const numbers = fromArray([1, 2, 3]);
	const empty = list<number>();

	// When: reading both ends of each
	const ends = [first(numbers), last(numbers), first(empty), last(empty)];

	// Then: the full list has Some ends, the empty one None
	assertEquals(ends, [Some(1), Some(3), None(), None()]);
});

Deno.test("len() and isEmpty() measure the list", () => {
	// Given: an empty list and a list of two
	const empty = list<string>();
	const two = fromArray(["a", "b"]);

	// When: measuring both
	const measured = [len(empty), isEmpty(empty), len(two), isEmpty(two)];

	// Then: they report their length and emptiness
	assertEquals(measured, [0, true, 2, false]);
});

import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { entries, get, has, isEmpty, keys, len, values } from "./access.ts";
import { fromEntries } from "./convert.ts";
import { dict } from "./core.ts";

Deno.test("get() is Some for a present key and None for a missing one", () => {
	// Given: a dict of one port
	const ports = fromEntries([["http", 80]]);

	// When: reading a present and a missing key
	const present = get(ports, "http");
	const missing = get(ports, "ftp");

	// Then: Some and None, typed as an Option
	assertEquals(present, Some(80));
	assertEquals(missing, None());
	assertType<IsExact<typeof present, Option<number>>>(true);
});

Deno.test("get() tells an undefined value from a missing key", () => {
	// Given: a dict whose value is undefined
	const maybe = fromEntries<string, number | undefined>([["a", undefined]]);

	// When: reading it and a missing key
	const read = [get(maybe, "a"), get(maybe, "b")];

	// Then: Some(undefined), then None
	assertEquals(read, [Some(undefined), None()]);
});

Deno.test("has(), len() and isEmpty() measure the dict", () => {
	// Given: an empty dict and a dict of two
	const empty = dict<string, number>();
	const two = fromEntries([
		["a", 1],
		["b", 2],
	]);

	// When: measuring both
	const measured = [
		has(two, "a"),
		has(two, "z"),
		len(two),
		isEmpty(two),
		len(empty),
		isEmpty(empty),
	];

	// Then: they report membership, size and emptiness
	assertEquals(measured, [true, false, 2, false, 0, true]);
});

Deno.test("keys(), values() and entries() follow insertion order", () => {
	// Given: a dict of two
	const two = fromEntries([
		["a", 1],
		["b", 2],
	]);

	// When: reading its keys, values and entries
	const read = [[...keys(two)], [...values(two)], [...entries(two)]];

	// Then: each is in insertion order
	assertEquals(read, [
		["a", "b"],
		[1, 2],
		[
			["a", 1],
			["b", 2],
		],
	]);
});

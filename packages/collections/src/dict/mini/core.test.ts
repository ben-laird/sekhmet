import { None, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { get, keys, len } from "./access.ts";
import { type Dict, dict, keyedBy } from "./core.ts";
import { insert, remove } from "./mutation.ts";

interface Point {
	readonly x: number;
	readonly y: number;
}

const byCoordinates = ({ x, y }: Point): string => `${x},${y}`;

Deno.test("dict() compares keys as Map does", () => {
	// Given: an empty dict keyed by objects
	const labels = dict<Point, string>();
	const origin = { x: 0, y: 0 };
	insert(labels, { key: origin, value: "origin" });

	// When: reading by the same object and by an equal one
	const same = get(labels, origin);
	const equal = get(labels, { x: 0, y: 0 });

	// Then: only the same object finds it (by reference)
	assertEquals(same, Some("origin"));
	assertEquals(equal, None());
});

Deno.test("dict() treats 0 and -0, and NaN and NaN, as one key", () => {
	// Given: a dict keyed by numbers
	const numbers = dict<number, string>();
	insert(numbers, { key: 0, value: "zero" });
	insert(numbers, { key: Number.NaN, value: "nan" });

	// When: reading by -0 and by another NaN
	const read = [get(numbers, -0), get(numbers, Number.NaN)];

	// Then: SameValueZero finds both
	assertEquals(read, [Some("zero"), Some("nan")]);
});

Deno.test("keyedBy() compares keys by their projection", () => {
	// Given: a dict keyed by coordinates
	const labels = keyedBy<Point, string>({ key: byCoordinates });
	insert(labels, { key: { x: 0, y: 0 }, value: "origin" });

	// When: reading by an equal point, and by another
	const equal = get(labels, { x: 0, y: 0 });
	const other = get(labels, { x: 1, y: 0 });

	// Then: equal points are the same key
	assertEquals(equal, Some("origin"));
	assertEquals(other, None());
});

Deno.test("keyedBy() keeps the key an entry was first inserted with", () => {
	// Given: a dict keyed case-insensitively, holding "Ada"
	const users = keyedBy<string, number>({
		key: (name) => name.toLowerCase(),
	});
	insert(users, { key: "Ada", value: 1 });

	// When: inserting under an equal key
	const replaced = insert(users, { key: "ADA", value: 2 });

	// Then: only the value changes; the original key stays
	assertEquals(replaced, Some(1));
	assertEquals([...users], [["Ada", 2]]);
});

Deno.test("keyedBy() starts with its entries, a later one winning", () => {
	// Given: entries with a repeated projected key
	const entries: [Point, string][] = [
		[{ x: 0, y: 0 }, "first"],
		[{ x: 1, y: 1 }, "diagonal"],
		[{ x: 0, y: 0 }, "second"],
	];

	// When: building a keyed dict of them
	const labels = keyedBy({ key: byCoordinates, entries });

	// Then: one entry per projection, with the last value and first key
	assertEquals(len(labels), 2);
	assertEquals(get(labels, { x: 0, y: 0 }), Some("second"));
	assertEquals(
		[...keys(labels)].map((point) => point === entries[0]?.[0]),
		[true, false],
	);
});

Deno.test("a dict iterates [key, value] pairs in insertion order", () => {
	// Given: a dict with three entries, one removed and re-added
	const ports = dict<string, number>();
	insert(ports, { key: "http", value: 80 });
	insert(ports, { key: "ssh", value: 22 });
	insert(ports, { key: "https", value: 443 });
	remove(ports, "http");
	insert(ports, { key: "http", value: 8080 });

	// When: iterating it
	const pairs = [...ports];

	// Then: the re-added key comes last, and updates keep their place
	assertEquals(pairs, [
		["ssh", 22],
		["https", 443],
		["http", 8080],
	]);
});

Deno.test("a dict is invariant in its key and value types", () => {
	// Given: a dict of strings to numbers
	const narrow = dict<string, number>();

	// When: assigning it to wider and narrower types
	// @ts-expect-error: a wider value type would let a string in
	const widerValue: Dict<string, number | string> = narrow;
	// @ts-expect-error: a wider key type would let a number key in
	const widerKey: Dict<string | number, number> = narrow;
	// @ts-expect-error: a narrower value type would read a number as 1
	const narrowerValue: Dict<string, 1> = dict<string, number>();

	// Then: none compiles; at run time they are plain dicts
	assertEquals([len(widerValue), len(widerKey), len(narrowerValue)], [0, 0, 0]);
});

import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import {
	compareNumbers,
	compareStrings,
	type Ordering,
	reverse,
} from "@sekhmet/enum/ordering/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { fromArray } from "./convert.ts";
import { list } from "./core.ts";
import { binarySearch, find, position } from "./search.ts";

/** A seeded PRNG (mulberry32), so a failing case can be replayed. */
function random(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A random integer in `[0, below)`. */
function integer({
	next,
	below,
}: {
	readonly next: () => number;
	readonly below: number;
}): number {
	return Math.floor(next() * below);
}

/** The binary search's specification, by a linear scan of sorted numbers. */
function linearSearch({
	items,
	target,
}: {
	readonly items: readonly number[];
	readonly target: number;
}): Result<number, number> {
	for (const [index, item] of items.entries()) {
		if (item === target) return Ok(index);
		if (item > target) return Err(index);
	}
	return Err(items.length);
}

Deno.test("find() returns the first passing element", () => {
	// Given: a list with two even numbers
	const numbers = fromArray([1, 4, 6]);

	// When: finding an even one, and one over 10
	const even = find(numbers, (n) => n % 2 === 0);
	const big = find(numbers, (n) => n > 10);

	// Then: the first even one is found, and nothing is over 10
	assertEquals(even, Some(4));
	assertEquals(big, None());
});

Deno.test("find() narrows by a type-guard predicate", () => {
	// Given: a list of strings and numbers
	const mixed = fromArray<string | number>(["a", 2, "c"]);

	// When: finding a number with a type guard
	const found = find(mixed, (v): v is number => typeof v === "number");

	// Then: the result is an Option of the guarded type
	assertType<IsExact<typeof found, Option<number>>>(true);
	assertEquals(found, Some(2));
});

Deno.test("position() returns the first passing index", () => {
	// Given: a list with a repeated letter
	const letters = fromArray(["a", "b", "b"]);

	// When: looking for b, and for z
	const b = position(letters, (l) => l === "b");
	const z = position(letters, (l) => l === "z");

	// Then: b's first index is found, and z is missing
	assertEquals(b, Some(1));
	assertEquals(z, None());
});

Deno.test("binarySearch() finds the first match, or the insertion point", async (t) => {
	// Given: a sorted list with a repeated value
	const sorted = fromArray([1, 3, 3, 3, 7]);
	const search = (target: number) => {
		return binarySearch(sorted, { target, compare: compareNumbers });
	};

	await t.step("a present value is Ok of its first index", () => {
		// When: searching for 3 and for the ends
		const found = [search(3), search(1), search(7)];

		// Then: each is Ok of its first index
		assertEquals(found, [Ok(1), Ok(0), Ok(4)]);
	});

	await t.step("a missing value is Err of where it would go", () => {
		// When: searching before, between and after the elements
		const missing = [search(0), search(2), search(5), search(9)];

		// Then: each is Err of the index that keeps the list sorted
		assertEquals(missing, [Err(0), Err(1), Err(4), Err(5)]);
	});

	await t.step("an empty list is Err(0)", () => {
		// When: searching an empty list
		const empty = binarySearch(list<number>(), {
			target: 1,
			compare: compareNumbers,
		});

		// Then: the only insertion point is 0
		assertEquals(empty, Err(0));
	});
});

Deno.test("binarySearch() follows the comparison it is given", () => {
	// Given: a list sorted in descending order, and the reversed comparison
	const descending = fromArray(["c", "b", "a"]);
	const compare = (a: string, b: string): Ordering => {
		return reverse(compareStrings(a, b));
	};

	// When: searching it by that comparison
	const found = binarySearch(descending, { target: "a", compare });
	const missing = binarySearch(descending, { target: "bb", compare });

	// Then: positions are in the list's own order
	assertEquals(found, Ok(2));
	assertEquals(missing, Err(1));
});

Deno.test("binarySearch() agrees with a linear scan (property)", () => {
	// Given: many random sorted lists, with repeats, and random targets
	const next = random(117);
	for (let run = 0; run < 500; run++) {
		const length = integer({ next, below: 40 });
		const items = Array.from({ length }, () => integer({ next, below: 20 }));
		items.sort((a, b) => a - b);
		const target = integer({ next, below: 22 }) - 1;

		// When: searching, and scanning for the first element not below it
		const searched = binarySearch(fromArray(items), {
			target,
			compare: compareNumbers,
		});
		const scanned = linearSearch({ items, target });

		// Then: Ok of the first match when present, else Err of the scan's index
		assertEquals(searched, scanned, `items ${items}, target ${target}`);
	}
});

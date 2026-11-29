import { assertEquals } from "@std/assert";
import { fromArray, fromIterable, toArray } from "./convert.ts";

Deno.test("fromArray(), fromIterable() and toArray() copy", () => {
	// Given: a source array and a set
	const source = [1, 2];
	const fromSource = fromArray(source);
	const fromSet = fromIterable(new Set(["x", "y"]));

	// When: changing the source and an exported copy
	source.push(3);
	const exported = toArray(fromSource);
	exported.push(4);

	// Then: neither change reaches the list
	assertEquals(toArray(fromSource), [1, 2]);
	assertEquals(toArray(fromSet), ["x", "y"]);
});

Deno.test("fromArray() reads a hole as undefined", () => {
	// Given: a sparse array
	const sparse: (number | undefined)[] = [1];
	sparse[2] = 3;

	// When: making a list of it
	const filled = fromArray(sparse);

	// Then: the hole is an undefined element
	assertEquals(toArray(filled), [1, undefined, 3]);
	assertEquals(Object.hasOwn(toArray(filled), 1), true);
});

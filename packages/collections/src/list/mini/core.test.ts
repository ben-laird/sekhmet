import { assertEquals } from "@std/assert";
import { len } from "./access.ts";
import { fromArray } from "./convert.ts";
import { type List, list } from "./core.ts";
import { push } from "./mutation.ts";

Deno.test("a list iterates its elements in order", () => {
	// Given: a list of three letters
	const letters = fromArray(["a", "b", "c"]);

	// When: iterating it with for…of and spread
	const seen: string[] = [];
	for (const letter of letters) seen.push(letter);

	// Then: both see the elements in order
	assertEquals(seen, ["a", "b", "c"]);
	assertEquals([...letters], ["a", "b", "c"]);
});

Deno.test("list() is empty", () => {
	// Given: nothing

	// When: making an empty list
	const empty = list<number>();

	// Then: it has no elements
	assertEquals(len(empty), 0);
	assertEquals([...empty], []);
});

Deno.test("a list is invariant in its element type", () => {
	// Given: a list of strings and a list of strings or numbers
	const strings = list<string>();
	const mixed = list<string | number>();

	// When: assigning one to the other's type, in both orders
	// @ts-expect-error: a wider list would let a number into strings
	const widened: List<string | number> = strings;
	// @ts-expect-error: a narrower list would read a number as a string
	const narrowed: List<string> = mixed;

	// Then: neither compiles; at run time they are plain lists
	assertEquals(push(widened, 1), push(narrowed, "a"));
});

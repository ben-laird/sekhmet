import { Option } from "@sekhmet/enum/option";
import { compareNumbers } from "@sekhmet/enum/ordering/mini";
import { Result } from "@sekhmet/enum/result";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { ListError } from "@/src/list-error/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { fromArray, List, list } from "./mod.ts";

Deno.test("main constructors return main Lists whose methods chain", () => {
	// Given: a main list
	const numbers = fromArray([1, 3, 7]);

	// When: chaining reads and searches
	const doubled = numbers
		.get(1)
		.map((n) => n * 2)
		.unwrapOr(0);
	// {}
	const insertAt = numbers
		.binarySearch({ target: 5, compare: compareNumbers })
		.unwrapErr();
	// {}

	// Then: each step ran, on main values
	assertInstanceOf(numbers, List);
	assertEquals([doubled, insertAt], [6, 2]);
});

Deno.test("main methods return main Options, Results and ListErrors", () => {
	// Given: a main list of two
	const letters = fromArray(["a", "b"]);

	// When: reading, pushing and setting out of bounds
	const read = letters.first();
	const pushed = letters.push("c");
	const refused = letters.set({ index: 9, value: "z" });

	// Then: every value is the main class, typed as such
	assertInstanceOf(read, Option);
	assertInstanceOf(pushed, Result);
	assertInstanceOf(refused.unwrapErr(), ListError);
	assertEquals(refused.unwrapErr().rejectedValue(), "z");
	assertType<IsExact<typeof read, Option<string>>>(true);
});

Deno.test("a main List is a mini List, and shares its storage", () => {
	// Given: a main list, and a main view of a mini list
	const main = list<number>();
	const source = mini.fromArray([1]);
	const view = List.fromMini(source);

	// When: pushing through mini functions and main methods
	mini.push(main, 1);
	view.push(2);

	// Then: mini functions accept main lists, and the view shares the array
	assertEquals(main.toArray(), [1]);
	assertEquals(mini.toArray(source), [1, 2]);
	assertEquals([...view], [1, 2]);
});

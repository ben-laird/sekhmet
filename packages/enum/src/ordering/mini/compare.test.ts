import { assertEquals } from "@std/assert";
import { unionKinds } from "@/src/core/mini/exit.ts";
import {
	compareBy,
	compareByString,
	compareNumbers,
	compareStrings,
} from "./compare.ts";

Deno.test("compareNumbers returns Less when lhs < rhs", () => {
	// Given: two numbers where left is smaller
	/** The left-hand number, below {@linkcode LARGER}. */
	const SMALLER = 1;

	/** The right-hand number, above {@linkcode SMALLER}. */
	const LARGER = 2;

	// When: comparing them
	const result = compareNumbers(SMALLER, LARGER);

	// Then: result is Less
	assertEquals(
		unionKinds(result),
		"Less",
		"a smaller number should compare Less than a larger one",
	);
});

Deno.test("compareNumbers returns Greater when lhs > rhs", () => {
	// Given: two numbers where left is larger
	/** The left-hand number, above {@linkcode SMALLER}. */
	const LARGER = 2;

	/** The right-hand number, below {@linkcode LARGER}. */
	const SMALLER = 1;

	// When: comparing them
	const result = compareNumbers(LARGER, SMALLER);

	// Then: result is Greater
	assertEquals(
		unionKinds(result),
		"Greater",
		"a larger number should compare Greater than a smaller one",
	);
});

Deno.test("compareNumbers returns Equal when lhs === rhs", () => {
	// Given: two equal numbers
	/** The number on both sides of the comparison. */
	const SAME = 5;

	// When: comparing them
	const result = compareNumbers(SAME, SAME);

	// Then: result is Equal
	assertEquals(
		unionKinds(result),
		"Equal",
		"a number should compare Equal to itself",
	);
});

Deno.test("compareStrings returns Less when lhs < rhs lexicographically", () => {
	// Given: two strings where left comes first alphabetically
	/** The left-hand string, sorting before {@linkcode LATER}. */
	const EARLIER = "apple";

	/** The right-hand string, sorting after {@linkcode EARLIER}. */
	const LATER = "banana";

	// When: comparing them
	const result = compareStrings(EARLIER, LATER);

	// Then: result is Less
	assertEquals(
		unionKinds(result),
		"Less",
		"a string that sorts first should compare Less",
	);
});

Deno.test("compareStrings returns Greater when lhs > rhs lexicographically", () => {
	// Given: two strings where left comes after alphabetically
	/** The left-hand string, sorting after {@linkcode EARLIER}. */
	const LATER = "zebra";

	/** The right-hand string, sorting before {@linkcode LATER}. */
	const EARLIER = "apple";

	// When: comparing them
	const result = compareStrings(LATER, EARLIER);

	// Then: result is Greater
	assertEquals(
		unionKinds(result),
		"Greater",
		"a string that sorts last should compare Greater",
	);
});

Deno.test("compareStrings returns Equal when lhs === rhs", () => {
	// Given: two equal strings
	/** The string on both sides of the comparison. */
	const SAME = "hello";

	// When: comparing them
	const result = compareStrings(SAME, SAME);

	// Then: result is Equal
	assertEquals(
		unionKinds(result),
		"Equal",
		"a string should compare Equal to itself",
	);
});

Deno.test("compareBy extracts numeric key and compares", () => {
	// Given: objects with numeric properties
	/** Alice's age, the compared key, above {@linkcode BOB_AGE}. */
	const ALICE_AGE = 30;

	/** Bob's age, the compared key, below {@linkcode ALICE_AGE}. */
	const BOB_AGE = 25;

	interface Person {
		name: string;
		age: number;
	}
	const alice: Person = { name: "Alice", age: ALICE_AGE };
	const bob: Person = { name: "Bob", age: BOB_AGE };

	// When: comparing by age
	const result = compareBy(alice, bob, (p) => p.age);

	// Then: result is Greater (30 > 25)
	assertEquals(
		unionKinds(result),
		"Greater",
		"the older person should compare Greater by age",
	);
});

Deno.test("compareByString extracts string key and compares", () => {
	// Given: objects with string properties
	/** Alice's name, the compared key, sorting before {@linkcode BOB_NAME}. */
	const ALICE_NAME = "Alice";

	/** Bob's name, the compared key, sorting after {@linkcode ALICE_NAME}. */
	const BOB_NAME = "Bob";

	interface Person {
		name: string;
		age: number;
	}
	const alice: Person = { name: ALICE_NAME, age: 30 };
	const bob: Person = { name: BOB_NAME, age: 25 };

	// When: comparing by name
	const result = compareByString(alice, bob, (p) => p.name);

	// Then: result is Less ("Alice" < "Bob")
	assertEquals(
		unionKinds(result),
		"Less",
		"the person whose name sorts first should compare Less by name",
	);
});

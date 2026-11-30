import { assertEquals } from "@std/assert";
import { unionKinds } from "@/src/core/mini/exit.ts";
import { andThen, andThenWith, reverse, toNumber } from "./combinators.ts";
import { Equal, Greater, Less } from "./core.ts";

Deno.test("reverse swaps Less and Greater, keeps Equal", () => {
	// Given: the three ordering states
	const less = Less();
	const equal = Equal();
	const greater = Greater();

	// When: reversing each

	// Then: Less becomes Greater, Greater becomes Less, Equal stays Equal
	assertEquals(
		unionKinds(reverse(less)),
		"Greater",
		"a Less ordering should reverse to Greater",
	);

	assertEquals(
		unionKinds(reverse(equal)),
		"Equal",
		"an Equal ordering should reverse to itself",
	);

	assertEquals(
		unionKinds(reverse(greater)),
		"Less",
		"a Greater ordering should reverse to Less",
	);
});

Deno.test("andThen returns first ordering if not Equal", () => {
	// Given: a Less ordering and a Greater ordering
	const less = Less();
	const greater = Greater();
	const other = Equal();

	// When: chaining with andThen

	// Then: the first ordering is returned, ignoring the second
	assertEquals(
		unionKinds(andThen(less, other)),
		"Less",
		"a Less first ordering should win over the tie-breaker",
	);

	assertEquals(
		unionKinds(andThen(greater, other)),
		"Greater",
		"a Greater first ordering should win over the tie-breaker",
	);
});

Deno.test("andThen returns second ordering if first is Equal", () => {
	// Given: an Equal ordering and various second orderings
	const equal = Equal();

	// When: chaining with andThen

	// Then: the second ordering is returned
	assertEquals(
		unionKinds(andThen(equal, Less())),
		"Less",
		"a tie should defer to a Less tie-breaker",
	);

	assertEquals(
		unionKinds(andThen(equal, Equal())),
		"Equal",
		"a tie should defer to an Equal tie-breaker",
	);

	assertEquals(
		unionKinds(andThen(equal, Greater())),
		"Greater",
		"a tie should defer to a Greater tie-breaker",
	);
});

Deno.test("andThenWith only calls function when Equal", () => {
	// Given: orderings and a function that tracks calls
	let called = false;
	const fn = (): typeof result => {
		called = true;
		return result;
	};
	const result = Greater();

	// When: using andThenWith with Less
	called = false;
	andThenWith(Less(), fn);

	// Then: function was not called
	assertEquals(
		called,
		false,
		"a Less ordering should not call the tie-breaker",
	);

	// When: using andThenWith with Greater
	called = false;
	andThenWith(Greater(), fn);

	// Then: function was not called
	assertEquals(
		called,
		false,
		"a Greater ordering should not call the tie-breaker",
	);

	// When: using andThenWith with Equal
	called = false;
	const actual = andThenWith(Equal(), fn);

	// Then: function was called and result returned
	assertEquals(called, true, "an Equal ordering should call the tie-breaker");

	assertEquals(
		unionKinds(actual),
		"Greater",
		"a tie should take the tie-breaker's ordering",
	);
});

Deno.test("toNumber returns -1 for Less, 0 for Equal, 1 for Greater", () => {
	// Given: the three ordering states
	/** The number a Less ordering stands for. */
	const LESS_NUMBER = -1;

	/** The number an Equal ordering stands for. */
	const EQUAL_NUMBER = 0;

	/** The number a Greater ordering stands for. */
	const GREATER_NUMBER = 1;

	// When: converting to numbers

	// Then: correct numeric values are returned
	assertEquals(
		toNumber(Less()),
		LESS_NUMBER,
		"a Less ordering should convert to -1",
	);

	assertEquals(
		toNumber(Equal()),
		EQUAL_NUMBER,
		"an Equal ordering should convert to 0",
	);

	assertEquals(
		toNumber(Greater()),
		GREATER_NUMBER,
		"a Greater ordering should convert to 1",
	);
});

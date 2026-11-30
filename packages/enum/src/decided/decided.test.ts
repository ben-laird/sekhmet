/**
 * The types that settle a parameter which a receiver and an argument both
 * have a type for: the receiver decides, and the argument only where the
 * receiver leaves the parameter open.
 */

import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type {
	Accepted,
	Decided,
	DecidedInput,
	WhenInputOpen,
} from "./decided.ts";

/** `any`, as untyped code hands it over. */
type Any = ReturnType<typeof JSON.parse>;

Deno.test("Decided is the receiver's type, or the argument's where that is never", () => {
	// Given: a receiver that has a type, and one that has none

	// When: each is settled against an argument

	// Then: the argument's counts only for the one that has none
	assertType<IsExact<Decided<number, string>, number>>(true);
	assertType<IsExact<Decided<never, string>, string>>(true);
	assertType<IsExact<Decided<never, never>, never>>(true);

	// Then: it is never a union of the two, and a union isn't split
	assertType<IsExact<Decided<number, string>, number | string>>(false);
	assertType<IsExact<Decided<1 | 2, string>, 1 | 2>>(true);

	// Then: any and unknown are types like any other
	assertType<IsExact<Decided<Any, string>, Any>>(true);
	assertType<IsExact<Decided<unknown, string>, unknown>>(true);

	assertEquals(
		define<Decided<never, string>>("a"),
		"a",
		"an open type should take the argument's value",
	);
});

Deno.test("Accepted is what Decided settles on", () => {
	// Given: a receiver that has a type, and one that has none

	// When: each accepts an argument

	// Then: it accepts the type they settle on, and no other
	assertType<IsExact<Accepted<number, string>, number>>(true);
	assertType<IsExact<Accepted<never, string>, string>>(true);
	assertType<IsExact<Accepted<never, never>, never>>(true);
	assertType<IsExact<Accepted<Any, string>, Any>>(true);

	assertEquals(
		define<Accepted<never, string>>("a"),
		"a",
		"an open type should accept the argument's value",
	);
});

Deno.test("DecidedInput is the receiver's type, or the argument's where that is unknown", () => {
	// Given: a receiver that reads something, and one that reads nothing

	// When: each is settled against an argument

	// Then: the argument's counts only for the one that reads nothing
	assertType<IsExact<DecidedInput<number, string>, number>>(true);
	assertType<IsExact<DecidedInput<unknown, string>, string>>(true);
	assertType<IsExact<DecidedInput<never, string>, never>>(true);

	// Then: any is a type like any other
	assertType<IsExact<DecidedInput<Any, string>, Any>>(true);

	// Then: it is never an intersection of the two
	assertType<IsExact<DecidedInput<{ a: 1 }, { b: 2 }>, { a: 1 }>>(true);

	// Then: with no argument's type, it is the receiver's
	assertType<IsExact<DecidedInput<number>, number>>(true);
	assertType<IsExact<DecidedInput<unknown>, unknown>>(true);

	assertEquals(
		define<DecidedInput<unknown, string>>("a"),
		"a",
		"an open input should take the argument's value",
	);
});

Deno.test("WhenInputOpen chooses the argument's type by the receiver's input", () => {
	// Given: a receiver that reads something, and one that reads nothing

	// When: each chooses

	// Then: only the one that reads nothing takes the open type
	assertType<IsExact<WhenInputOpen<number, "open", "fixed">, "fixed">>(true);
	assertType<IsExact<WhenInputOpen<unknown, "open", "fixed">, "open">>(true);
	assertType<IsExact<WhenInputOpen<Any, "open", "fixed">, "fixed">>(true);

	assertEquals(
		define<WhenInputOpen<unknown, "open", "fixed">>("open"),
		"open",
		"an open input should choose the open type",
	);
});

Deno.test("a generic receiver's type accepts, and is accepted as, what it decides", () => {
	// Given: code generic over the receiver's type
	const decide = <T>(value: T): Decided<T, T> => value;
	const undecide = <T>(value: Decided<T, T>): T => value;
	const decideInput = <I>(value: I): DecidedInput<I, I> => value;
	const undecideInput = <I>(value: DecidedInput<I, I>): I => value;

	// When: a value goes there and back
	const values = [undecide(decide("a")), undecideInput(decideInput("a"))];

	// Then: it keeps its type
	assertType<IsExact<typeof values, string[]>>(true);

	assertEquals(values, ["a", "a"], "each value should be unchanged");

	// When: another type parameter's value is used for it
	// @ts-expect-error: U isn't T
	const mixed = <T, U>(value: U): Decided<T, U> => value;

	// Then: it doesn't compile
	assertEquals(typeof mixed, "function", "it should only be written");
});

/** Returns a value checked against a type. */
function define<T>(value: T): T {
	return value;
}

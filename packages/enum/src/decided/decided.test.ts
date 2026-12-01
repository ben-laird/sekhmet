/**
 * The types that settle a parameter which a receiver and an argument both
 * have a type for: the receiver decides, and the argument only where the
 * receiver leaves the parameter open.
 */

import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Accepted, Decided } from "./decided.ts";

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

Deno.test("a generic receiver's type accepts, and is accepted as, what it decides", () => {
	// Given: code generic over the receiver's type
	const decide = <T>(value: T): Decided<T, T> => value;
	const undecide = <T>(value: Decided<T, T>): T => value;

	// When: a value goes there and back
	const value = undecide(decide("a"));

	// Then: it keeps its type
	assertType<IsExact<typeof value, "a">>(true);

	assertEquals(value, "a", "the value should be unchanged");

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

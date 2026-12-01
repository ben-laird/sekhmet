/**
 * The type that settles a parameter which a receiver and an argument both
 * have a type for: the receiver decides, and the argument only where the
 * receiver leaves the parameter open.
 */

import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Decided, Merge, Settled, Taken } from "./decided.ts";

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

	// Then: an argument with no type of its own changes nothing
	assertType<IsExact<Decided<number, never>, number>>(true);

	// Then: any and unknown are types like any other
	assertType<IsExact<Decided<Any, string>, Any>>(true);
	assertType<IsExact<Decided<unknown, string>, unknown>>(true);
	assertType<IsExact<Decided<never, Any>, Any>>(true);
	assertType<IsExact<Decided<never, unknown>, unknown>>(true);
	assertType<IsExact<Decided<number, Any>, number>>(true);

	assertEquals(
		define<Decided<never, string>>("a"),
		"a",
		"an open type should take the argument's value",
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

Deno.test("a generic receiver's type decides, whatever the argument's is", () => {
	// Given: code generic over the receiver's type, or a member of it, whose
	// argument has no type, or another
	const decide = <T>(value: T): Decided<T, never> => value;
	const undecide = <T>(value: Decided<T, never>): T => value;
	const decideOther = <T, U>(value: T): Decided<T, U> => value;
	const decideMember = <T>(value: string): Decided<T | string, T> => value;

	// Given: code generic over the argument's type, whose receiver has none
	const decideOpen = <U>(value: U): Decided<never, U> => value;
	const undecideOpen = <U>(value: Decided<never, U>): U => value;

	// When: a value goes through each
	const kept = undecide(decide("a"));
	const opened = undecideOpen(decideOpen("a"));

	// Then: it keeps its type
	assertType<IsExact<typeof kept, "a">>(true);
	assertType<IsExact<typeof opened, "a">>(true);

	assertEquals(
		[kept, opened, decideOther("a"), decideMember("a")],
		["a", "a", "a", "a"],
		"each value should be unchanged",
	);

	// When: what was decided against another type is used as the receiver's
	// @ts-expect-error: where T is never, it is a U
	const undecideOther = <T, U>(value: Decided<T, U>): T => value;

	// Then: it doesn't compile
	assertEquals(typeof undecideOther, "function", "it should only be written");
});

Deno.test("Taken is the same type as Decided, where the receiver's type is known", () => {
	// Given: receivers that have a type, and that have none

	// When: each is settled against an argument
	const open = define<Taken<never, string>>("a");

	// Then: it is what Decided is
	assertType<IsExact<Taken<number, string>, number>>(true);
	assertType<IsExact<Taken<never, string>, string>>(true);
	assertType<IsExact<Taken<1 | 2, string>, 1 | 2>>(true);
	assertType<IsExact<Taken<Any, string>, Any>>(true);
	assertType<IsExact<Taken<unknown, string>, unknown>>(true);

	assertEquals(open, "a", "an open type should take the argument's value");
});

Deno.test("Merge is the receiver's type where its probe is settled, in generic code too", () => {
	// Given: code generic over the receiver's type
	const settle = <T, U>(value: Merge<Settled | string, T, U>): T => value;

	// When: a value goes through it
	const value = settle("a");

	// Then: it is the receiver's, and what Decided says where the probe is open
	assertType<IsExact<Merge<Settled, number, string>, number>>(true);
	assertType<IsExact<Merge<never, number, string>, number>>(true);
	assertType<IsExact<Merge<never, never, string>, string>>(true);

	assertEquals(value, "a", "the value should be unchanged");
});

/** Returns a value checked against a type. */
function define<T>(value: T): T {
	return value;
}

import { assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { type Either, Left, Right } from "@/src/either/mini/core.ts";
import * as TestSubject from "@/src/either/mini/transform.ts";

const left: Either<number, string> = Left(2);
const right: Either<number, string> = Right("abc");

Deno.test("mapLeft() maps a Left and passes a Right through", () => {
	// Given: a Left and a Right
	/** The factor the mapping scales a left value by. */
	const FACTOR = 10;

	// When: mapping the left side
	const mappedLeft = TestSubject.mapLeft(left, (n) => n * FACTOR);
	const mappedRight = TestSubject.mapLeft(right, (n) => n * FACTOR);

	// Then: only the Left changed
	assertEquals(mappedLeft, Left(20), "mapLeft should map a Left's value");

	assertEquals(
		mappedRight,
		Right("abc"),
		"mapLeft should pass a Right through unchanged",
	);
});

Deno.test("mapRight() maps a Right and passes a Left through", () => {
	// Given: a Left and a Right

	// When: mapping the right side
	const mappedLeft = TestSubject.mapRight(left, (s) => s.length);
	const mappedRight = TestSubject.mapRight(right, (s) => s.length);

	// Then: only the Right changed
	assertEquals(
		mappedLeft,
		Left(2),
		"mapRight should pass a Left through unchanged",
	);

	assertEquals(
		mappedRight,
		Right(3),
		"mapRight should map a Right's text to its length",
	);
});

Deno.test("mapEither() maps each side with its own handler", () => {
	// Given: a handler per side
	const handlers = {
		onLeft: (n: number) => n > 1,
		onRight: (s: string) => s.length,
	};

	// When: mapping a Left and a Right
	const mappedLeft = TestSubject.mapEither(left, handlers);
	const mappedRight = TestSubject.mapEither(right, handlers);

	// Then: each kept its side, mapped by its handler
	assertEquals(
		mappedLeft,
		Left(true),
		"a Left should stay Left, mapped by onLeft",
	);

	assertEquals(
		mappedRight,
		Right(3),
		"a Right should stay Right, mapped by onRight",
	);
	assertType<IsExact<typeof mappedLeft, Either<boolean, number>>>(true);
});

Deno.test("map() maps an Either whose sides share a type", () => {
	// Given: Eithers of numbers on both sides
	const sameLeft: Either<number, number> = Left(2);
	const sameRight: Either<number, number> = Right(3);

	// When: mapping them with one function
	const mappedLeft = TestSubject.map(sameLeft, String);
	const mappedRight = TestSubject.map(sameRight, String);

	// Then: the value changed and the side stayed
	assertEquals(
		mappedLeft,
		Left("2"),
		"map should transform a Left's value and keep it Left",
	);

	assertEquals(
		mappedRight,
		Right("3"),
		"map should transform a Right's value and keep it Right",
	);
	assertType<IsExact<typeof mappedLeft, Either<string, string>>>(true);
});

Deno.test("either() calls only the handler for its side", () => {
	// Given: tracking handlers
	const calls: string[] = [];
	const handlers = {
		onLeft: (n: number): string => {
			calls.push("left");
			return `n=${n}`;
		},
		onRight: (s: string): string => {
			calls.push("right");
			return `s=${s}`;
		},
	};

	// When: collapsing a Left, then a Right
	const fromLeft = TestSubject.either(left, handlers);
	const fromRight = TestSubject.either(right, handlers);

	// Then: each used its own handler, once
	assertEquals(
		[fromLeft, fromRight],
		["n=2", "s=abc"],
		"each Either should collapse through its own side's handler",
	);

	assertEquals(
		calls,
		["left", "right"],
		"each handler should run once, only for its own side",
	);
});

Deno.test("flip() swaps the sides and is its own inverse", () => {
	// Given: a Left and a Right

	// When: flipping each once and twice
	const once = [TestSubject.flip(left), TestSubject.flip(right)];
	const twice = once.map(TestSubject.flip);

	// Then: once swaps the side keeping the value; twice restores it
	assertEquals(
		once,
		[Right(2), Left("abc")],
		"one flip should swap the side and keep the value",
	);

	assertEquals(twice, [left, right], "two flips should restore the original");
	assertType<IsExact<(typeof once)[number], Either<string, number>>>(true);
});

Deno.test("intoInner() returns either side's value as a union", () => {
	// Given: a Left and a Right

	// When: taking their inner values
	const values = [TestSubject.intoInner(left), TestSubject.intoInner(right)];

	// Then: each value comes out, typed as the union of the sides
	assertEquals(
		values,
		[2, "abc"],
		"intoInner should return the value of whichever side is present",
	);
	assertType<IsExact<(typeof values)[number], number | string>>(true);
});

Deno.test("mapLeftOr() maps a Left and falls back on a Right", () => {
	// Given: a mapping of the left side and a fallback
	/** What mapLeftOr gives a Right. */
	const FALLBACK = -1;

	const options = { fallback: FALLBACK, mapping: (n: number) => n * 10 };

	// When: applying it to a Left and a Right
	const values = [
		TestSubject.mapLeftOr(left, options),
		TestSubject.mapLeftOr(right, options),
	];

	// Then: the Left is mapped; the Right gives the fallback
	assertEquals(
		values,
		[20, FALLBACK],
		"a Left should be mapped and a Right should give the fallback",
	);
});

Deno.test("mapRightOr() maps a Right and falls back on a Left", () => {
	// Given: a mapping of the right side and a fallback
	/** What mapRightOr gives a Left. */
	const FALLBACK = -1;

	const options = { fallback: FALLBACK, mapping: (s: string) => s.length };

	// When: applying it to a Left and a Right
	const values = [
		TestSubject.mapRightOr(left, options),
		TestSubject.mapRightOr(right, options),
	];

	// Then: the Right is mapped; the Left gives the fallback
	assertEquals(
		values,
		[FALLBACK, 3],
		"a Left should give the fallback and a Right should be mapped",
	);
});

Deno.test("inspectLeft() sees a Left only and returns the Either itself", () => {
	// Given: a call log
	const seen: number[] = [];

	// When: inspecting the left side of a Left and a Right
	const fromLeft = TestSubject.inspectLeft(left, (n) => seen.push(n));
	const fromRight = TestSubject.inspectLeft(right, (n) => seen.push(n));

	// Then: only the Left's value was seen, and each call returned its receiver
	assertEquals(seen, [2], "inspectLeft should see only the Left's value");

	assertStrictEquals(
		fromLeft,
		left,
		"inspectLeft should return the Left itself",
	);

	assertStrictEquals(
		fromRight,
		right,
		"inspectLeft should return the Right itself",
	);
});

Deno.test("inspectRight() sees a Right only and returns the Either itself", () => {
	// Given: a call log
	const seen: string[] = [];

	// When: inspecting the right side of a Left and a Right
	const fromLeft = TestSubject.inspectRight(left, (s) => seen.push(s));
	const fromRight = TestSubject.inspectRight(right, (s) => seen.push(s));

	// Then: only the Right's value was seen, and each call returned its receiver
	assertEquals(seen, ["abc"], "inspectRight should see only the Right's value");

	assertStrictEquals(
		fromLeft,
		left,
		"inspectRight should return the Left itself",
	);

	assertStrictEquals(
		fromRight,
		right,
		"inspectRight should return the Right itself",
	);
});

import { getStructParams } from "@sekhmet/primordials/struct";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	unreachable,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as mini from "../mini/mod.ts";
import { Enum } from "./mod.ts";

type Shape = mini.Split<{ Circle: [radius: number]; Square: [side: number] }>;

Deno.test("main Enum is an instance of mini Enum", () => {
	// Given: a main Enum
	/** The circle's radius. */
	const RADIUS = 2;

	const shape = new Enum<Shape>("Circle", RADIUS);

	// When: checking it against both classes
	const isMain = shape instanceof Enum;
	const isMini = shape instanceof mini.Enum;

	// Then: it is both, so it works with every mini function
	assertEquals(
		[isMain, isMini],
		[true, true],
		"a main Enum should be an instance of both the main and the mini Enum",
	);

	assertEquals(
		mini.union(shape),
		RADIUS,
		"a mini function should read a main Enum's value",
	);
});

Deno.test("main Enum methods narrow and match like their mini functions", () => {
	// Given: a main Enum holding a Square
	/** The square's side. */
	const SIDE = 3;

	const shape: Enum<Shape> = new Enum<Shape>("Square", SIDE);

	// When: narrowing with a method guard and matching with uncurried match
	const area = shape.match({
		Circle: (radius) => Math.PI * radius ** 2,
		Square: (side) => side ** 2,
	});
	const side = shape.isolate("Square") ? shape.union() : -1;

	// Then: both agree with the variant
	assertEquals(
		area,
		SIDE ** 2,
		"match should run the Square arm on the square's side",
	);

	assertEquals(
		side,
		SIDE,
		"the isolate guard should hold for a Square and expose its side",
	);

	assertEquals(
		shape.unionKinds(),
		"Square",
		"unionKinds should give the held variant's kind",
	);
});

Deno.test("main isolateAnd() narrows the value to a type-guard predicate", async (t) => {
	type Reading = mini.Split<{ Value: [value: string | number]; Missing: [] }>;

	await t.step("the guarded value is the guarded type", () => {
		// Given: a main Enum whose value may be a string or a number
		/** A numeric reading, which the number guard accepts. */
		const READING = 42;

		const reading: Enum<Reading> = new Enum<Reading>("Value", READING);

		// When: isolating Value with a guard for numbers
		if (
			reading.isolateAnd(
				"Value",
				(value): value is number => typeof value === "number",
			)
		) {
			// Then: only the Value arm is needed, and the value is a number
			const value = reading.union();
			assertType<IsExact<typeof value, number>>(true);

			assertEquals(
				reading.match({ Value: (n) => n + 1 }),
				READING + 1,
				"a match on the narrowed value should need only the Value arm",
			);
		} else {
			unreachable("a numeric Value should pass the number guard");
		}
	});

	await t.step("an unguarded match needs every arm", () => {
		// Given: a main Enum whose value may be a string or a number
		const reading: Enum<Reading> = new Enum<Reading>("Value", 42);

		/** What the lone Value arm returns. */
		const ARM_RESULT = 0;

		// When: matching with only the Value arm
		// @ts-expect-error: the Missing arm is missing
		const next = reading.match({ Value: () => ARM_RESULT });

		// Then: the match is rejected at compile time
		assertEquals(
			next,
			ARM_RESULT,
			"at runtime the Value arm should still run on a Value",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Enum holding a string
		const reading: Enum<Reading> = new Enum<Reading>("Value", "high");

		// When: the numeric guard fails
		if (
			reading.isolateAnd(
				"Value",
				(value): value is number => typeof value === "number",
			)
		) {
			unreachable("a string Value should fail the number guard");
		} else {
			// Then: it keeps its declared type
			assertType<IsExact<typeof reading, Enum<Reading>>>(true);
		}
	});
});

Deno.test("Enum.fromMini converts a mini Enum and keeps a main one", () => {
	// Given: a mini Enum and a main Enum
	/** The circles' radius. */
	const RADIUS = 1;

	const miniShape = new mini.Enum<Shape>("Circle", RADIUS);
	const mainShape = new Enum<Shape>("Circle", RADIUS);

	// When: converting both
	const converted = Enum.fromMini(miniShape);
	const kept = Enum.fromMini(mainShape);

	// Then: the mini one becomes main, and the main one is returned unchanged
	assertInstanceOf(
		converted,
		Enum,
		"fromMini should turn a mini Enum into a main one",
	);

	assertEquals(
		converted.union(),
		RADIUS,
		"the converted Enum should hold the mini Enum's value",
	);

	assertStrictEquals(
		kept,
		mainShape,
		"fromMini should return a main Enum unchanged",
	);
});

Deno.test("Enum.fromMini shares the mini instance's struct params", () => {
	// Given: a mini Enum
	const miniShape = new mini.Enum<Shape>("Circle", 1);

	// When: converting it to main
	const view = Enum.fromMini(miniShape);

	// Then: both read and write the same state
	assertStrictEquals(
		getStructParams(view),
		getStructParams(miniShape),
		"the converted Enum should share the mini Enum's struct params",
	);
});

Deno.test("Enum's iterator methods yield main Enums lazily", () => {
	// Given: a main Enum holding a Circle
	const shape = new Enum<Shape>("Circle", 1);

	// When: iterating the Enums that match Circle
	const matches = shape.iterAnyIsolated(new Set(["Circle"] as const));
	const [first] = [...matches];

	// Then: the yielded Enum is the main receiver itself
	assertInstanceOf(first, Enum, "the iterator should yield a main Enum");

	assertStrictEquals(
		first,
		shape,
		"the iterator should yield the receiver itself",
	);
});

/** A shape whose measure is of type `N`. */
type Sized<N> = mini.Split<{ Circle: [radius: N]; Square: [side: N] }>;

Deno.test("a union of main Enums of one family matches with the method and with mini's match alike", () => {
	// Given: a main Enum of one Sized type or of another
	/** The square's side. */
	const SIDE = 3;

	const pick = (exact: boolean): Enum<Sized<number>> | Enum<Sized<string>> => {
		return exact
			? new Enum<Sized<number>>("Square", SIDE)
			: new Enum<Sized<string>>("Square", "large");
	};
	const shape = pick(true);

	// When: matching it with the method and with mini's match
	const viaMethod = shape.match({
		Circle: (radius) => {
			assertType<IsExact<typeof radius, number | string>>(true);
			return String(radius);
		},
		Square: (side) => {
			assertType<IsExact<typeof side, number | string>>(true);
			return String(side);
		},
	});
	const viaMini = mini.match(shape)({
		Circle: (radius) => {
			assertType<IsExact<typeof radius, number | string>>(true);
			return String(radius);
		},
		Square: String,
	});

	// Then: both read the union as one enum and ran the Square arm
	assertEquals(
		[viaMethod, viaMini],
		[String(SIDE), String(SIDE)],
		"the method and mini's match should both run the Square arm",
	);
});

Deno.test("the match method still checks a union's arms for exhaustiveness", () => {
	// Given: a main Enum of one Sized type or of another
	const pick = (exact: boolean): Enum<Sized<number>> | Enum<Sized<string>> => {
		return exact
			? new Enum<Sized<number>>("Circle", 1)
			: new Enum<Sized<string>>("Circle", "small");
	};

	// When: a match misses the Square arm
	const missing = (): string => {
		// @ts-expect-error: the Square arm is missing
		return pick(true).match({ Circle: String });
	};

	// Then: it is a type error, so it is only type-checked, never run
	assertEquals(
		typeof missing,
		"function",
		"the rejected match should only be type-checked",
	);
});

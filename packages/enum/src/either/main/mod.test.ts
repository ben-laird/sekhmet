import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	unreachable,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as coreMini from "@/src/core/mini/mod.ts";
import { Option } from "@/src/option/main/mod.ts";
import * as optionMini from "@/src/option/mini/mod.ts";
import { Result } from "@/src/result/main/mod.ts";
import * as resultMini from "@/src/result/mini/mod.ts";
import * as mini from "../mini/mod.ts";
import { Either, Left, Right } from "./mod.ts";

Deno.test("Either methods chain on main constructors", () => {
	// Given: a main Left and a main Right
	/** The Left's starting value, at the threshold until it is incremented. */
	const START = 2;

	/** A Left over this value is doubled; one at or under it switches sides. */
	const THRESHOLD = 2;

	/** The Right's text, upper-cased by the chain. */
	const TEXT = "abc";

	const left = Left<number, string>(START);
	const right = Right<number, string>(TEXT);

	// When: chaining transformations on each
	const fromLeft = left
		.mapLeft((n) => n + 1)
		.leftAndThen((n) => (n > THRESHOLD ? Left(n * 2) : Right("small")))
		.leftOr(0);
	// {}
	const fromRight = right
		.mapRight((s) => s.toUpperCase())
		.flip()
		.unwrapLeft();
	// {}

	// Then: every step ran
	assertEquals(
		fromLeft,
		6,
		"the Left should be incremented past the threshold, then doubled",
	);

	assertEquals(
		fromRight,
		"ABC",
		"the Right should be upper-cased, then flipped to the Left",
	);
});

Deno.test("main Either is an instance of mini Either and mini Enum", () => {
	// Given: a main Left
	/** The Left's payload, read back through a mini function. */
	const PAYLOAD = 1;

	const value = Left(PAYLOAD);

	// When: checking it against the mini classes
	const classes = [
		value instanceof Either,
		value instanceof mini.Either,
		value instanceof coreMini.Enum,
	];

	// Then: it is all of them, so mini functions accept it
	assertEquals(
		classes,
		[true, true, true],
		"a main Either should be a main Either, a mini Either and a mini Enum",
	);

	assertEquals(
		mini.unwrapLeft(value),
		PAYLOAD,
		"a mini function should read a main Left's payload",
	);
});

Deno.test("Either.left and Either.right return main Options", () => {
	// Given: a main Left
	const value = Left<number, string>(3);

	// When: projecting each side to an Option
	const left = value.left().map((n) => n * 2);
	const right = value.right();

	// Then: the projections are main Options
	assertInstanceOf(
		left,
		Option,
		"a Left's left projection should be a main Option",
	);

	assertInstanceOf(
		right,
		Option,
		"a Left's right projection should be a main Option",
	);

	assertEquals(
		left.unwrap(),
		6,
		"the left projection should hold the Left's value, mapped",
	);

	assertEquals(
		right.isNone(),
		true,
		"a Left's right projection should be None",
	);
});

Deno.test("Either.either and Either.intoInner collapse to one value", () => {
	// Given: a main Left and a main Right
	/** The Right's text, returned as is by intoInner. */
	const TEXT = "a";

	const left = Left<number, string>(1);
	const right = Right<number, string>(TEXT);

	// When: collapsing them
	const described = [left, right].map((value) => {
		return value.either({
			onLeft: (n) => `number ${n}`,
			onRight: (s) => `text ${s}`,
		});
	});
	const inner = right.intoInner();

	// Then: each side's handler ran, and intoInner gave a plain union
	assertEquals(
		described,
		["number 1", `text ${TEXT}`],
		"either should run the Left's handler on a Left and the Right's on a Right",
	);

	assertEquals(inner, TEXT, "intoInner should return the Right's value");
	assertType<IsExact<typeof inner, number | string>>(true);
});

Deno.test("Either.map exists only for an Either whose sides share a type", async (t) => {
	await t.step("same type", () => {
		// Given: an Either of numbers on both sides
		const value: Either<number, number> = Right(2);

		// When: mapping it
		const mapped = value.map((n) => n * 10);

		// Then: it is a main Either on the same side
		assertInstanceOf(mapped, Either, "map should return a main Either");

		assertEquals(
			mapped.unwrapRight(),
			20,
			"map should transform the value and keep it on the Right",
		);
	});

	await t.step("different types", () => {
		// Given: an Either of a number or a string
		const value = Left<number, string>(1);

		// When: mapping it with a function of numbers alone
		// @ts-expect-error: map's mapping takes either side's value
		const misuse = (): unknown => value.map((n: number) => n + 1);

		// Then: it doesn't compile, so it is never called
		assertEquals(
			typeof misuse,
			"function",
			"the misuse should exist only as an uncalled function",
		);
	});
});

Deno.test("Either.factorNone exists only for an Either of Options", () => {
	// Given: an Either of Options, and an Either of numbers
	/** The value inside the Left's Some, factored out to the Option. */
	const PAYLOAD = 1;

	const options = Left<optionMini.Option<number>, optionMini.Option<string>>(
		optionMini.Some(PAYLOAD),
	);
	const plain = Left<number, string>(PAYLOAD);

	// When: factoring the None out
	const factored = options.factorNone();
	// @ts-expect-error: factorNone's this is an Either of Options
	const misuse = (): unknown => plain.factorNone();

	// Then: it returns a main Option of a main Either; the misuse doesn't compile
	assertInstanceOf(factored, Option, "factorNone should return a main Option");

	assertInstanceOf(
		factored.unwrap(),
		Either,
		"factorNone's Some should hold a main Either",
	);

	assertEquals(
		factored.unwrap().unwrapLeft(),
		PAYLOAD,
		"the factored Either should keep the Some's value on the Left",
	);

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should exist only as an uncalled function",
	);
});

Deno.test("Either.factorOk keeps two error sources apart in a main Result", () => {
	// Given: an Either of Results sharing a success type
	/** The Right's error message, kept on the Right of the factored error. */
	const MESSAGE = "io";

	const value = Right<
		resultMini.Result<number, string>,
		resultMini.Result<number, Error>
	>(resultMini.Err(new Error(MESSAGE)));

	// When: factoring the success out
	const factored = value.factorOk();

	// Then: it is a main Result whose error is a main Either
	assertInstanceOf(factored, Result, "factorOk should return a main Result");
	const error = factored.unwrapErr();

	assertInstanceOf(
		error,
		Either,
		"factorOk's error should be a main Either of the error sources",
	);

	assertEquals(
		error.unwrapRight().message,
		MESSAGE,
		"a Right's error should stay on the Right of the factored error",
	);
	assertType<IsExact<typeof factored, Result<number, Either<string, Error>>>>(
		true,
	);
});

Deno.test("Either.factorFirst returns a main Either in its pair", () => {
	// Given: an Either of pairs sharing a first element
	/** The first element both sides share. */
	const SHARED = "id";

	/** The Left's second element, left behind in the rest. */
	const REST = 1;

	const value = Left<[string, number], [string, boolean]>([SHARED, REST]);

	// When: factoring the first element out
	const [shared, rest] = value.factorFirst();

	// Then: the rest is a main Either
	assertEquals(shared, SHARED, "factorFirst should pull the first element out");

	assertInstanceOf(rest, Either, "factorFirst's rest should be a main Either");

	assertEquals(
		rest.unwrapLeft(),
		REST,
		"the rest should keep the second element on the Left",
	);
});

Deno.test("Either.isLeftAnd narrows a main Either", () => {
	// Given: a main Either of unknown on the left
	const value: Either<unknown, number> = Left("hello");

	// When: guarding with a string predicate
	assert(
		value.isLeftAnd((v): v is string => typeof v === "string"),
		"a Left of a string should pass a string guard",
	);

	// Then: only a Left arm is needed
	const shout = coreMini.match(value)({ Left: (v) => v.toUpperCase() });

	assertEquals(
		shout,
		"HELLO",
		"the narrowed Either should match with a Left arm alone",
	);
});

Deno.test("Either.isLeftOr and Either.isRightOr don't narrow", async (t) => {
	await t.step("isLeftOr", () => {
		// Given: a main Right whose value passes the predicate
		/** The Right's text, short enough to pass the predicate. */
		const TEXT = "ab";

		const value: Either<number, string> = Right(TEXT);

		// When: isLeftOr holds
		if (!value.isLeftOr((s) => s.length < 3)) {
			unreachable("a Right whose value passes should satisfy isLeftOr");
		}

		// Then: the value may still be Right, so it isn't a Left-only Either
		// @ts-expect-error: isLeftOr is not a type guard
		const narrowed: Either<number, never> = value;

		assertEquals(
			narrowed.unwrapRight(),
			TEXT,
			"a Right that passes isLeftOr should still be the Right",
		);
	});

	await t.step("isRightOr", () => {
		// Given: a main Left whose value passes the predicate
		/** The Left's value, positive so it passes the predicate. */
		const VALUE = 1;

		const value: Either<number, string> = Left(VALUE);

		// When: isRightOr holds
		if (!value.isRightOr((n) => n > 0)) {
			unreachable("a Left whose value passes should satisfy isRightOr");
		}

		// Then: the value may still be Left, so it isn't a Right-only Either
		// @ts-expect-error: isRightOr is not a type guard
		const narrowed: Either<never, string> = value;

		assertEquals(
			narrowed.unwrapLeft(),
			VALUE,
			"a Left that passes isRightOr should still be the Left",
		);
	});
});

Deno.test("a failed boolean-predicate Either.isLeftAnd keeps both sides", () => {
	// Given: a main Left whose value fails the predicate
	/** The Left's value, under the predicate's threshold. */
	const VALUE = 1;

	/** The predicate holds only for a value over this. */
	const THRESHOLD = 40;

	const value: Either<number, string> = Left(VALUE);

	// When: isLeftAnd fails
	if (value.isLeftAnd((n) => n > THRESHOLD)) {
		unreachable("a Left whose value fails should not satisfy isLeftAnd");
	}

	// Then: the else branch is still the whole main Either, not never
	assertType<IsExact<typeof value, Either<number, string>>>(true);

	assertEquals(
		value.unwrapLeft(),
		VALUE,
		"a Left that fails isLeftAnd should still be the same Left",
	);
});

Deno.test("Either.inspectLeft and inspectRight chain on the same main Either", () => {
	// Given: a main Left and a call log
	const value = Left<number, string>(2);
	const seen: string[] = [];

	// When: inspecting both sides in a chain
	const chained = value
		.inspectLeft((n) => seen.push(`left ${n}`))
		.inspectRight((s) => seen.push(`right ${s}`));
	// {}

	// Then: only the Left was seen, and the chain returned the same instance
	assertEquals(
		seen,
		["left 2"],
		"only the Left's inspector should run on a Left",
	);

	assertStrictEquals(
		chained,
		value,
		"inspecting should return the same Either instance",
	);
});

Deno.test("Either.mapLeftOr and mapRightOr fall back on the other side", () => {
	// Given: a main Left
	/** What each mapping returns when the Either is on the other side. */
	const FALLBACK = 0;

	const value = Left<number, string>(2);

	// When: mapping each side with a fallback
	const values = [
		value.mapLeftOr({ fallback: FALLBACK, mapping: (n) => n * 10 }),
		value.mapRightOr({ fallback: FALLBACK, mapping: (s) => s.length }),
	];

	// Then: its own side is mapped; the other side gives the fallback
	assertEquals(
		values,
		[20, FALLBACK],
		"a Left should be mapped by mapLeftOr and give the fallback from mapRightOr",
	);
});

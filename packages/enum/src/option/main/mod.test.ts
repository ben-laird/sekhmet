import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	unreachable,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as coreMini from "@/src/core/mini/mod.ts";
import { Err, Ok, Result } from "@/src/result/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { maybe, None, Option, Some } from "./mod.ts";

Deno.test("Option methods chain on main constructors", () => {
	// Given: a main Some
	/** The starting value, which doubles to 42. */
	const START = 21;

	/** The filter's limit, which the doubled value passes. */
	const LIMIT = 40;

	/** The default for an empty chain. */
	const DEFAULT = 0;

	const start = Some(START);

	// When: chaining transformations
	const label = start
		.map((n) => n * 2)
		.filter((n) => n > LIMIT)
		.mapOr("none", (n) => `got ${n}`);
	// {}

	// Then: every step ran
	assertEquals(
		label,
		`got ${START * 2}`,
		"a Some should run through map, filter and mapOr",
	);

	assertEquals(
		None<number>()
			.map((n) => n + 1)
			.unwrapOr(DEFAULT),
		DEFAULT,
		"a None should skip map and fall back to the default",
	);
});

Deno.test("main Option is an instance of mini Option and mini Enum", () => {
	// Given: a main Some
	/** The value the Some holds, which mini unwrap reads. */
	const VALUE = 1;

	const option = Some(VALUE);

	// When: checking it against the mini classes
	const classes = [
		option instanceof Option,
		option instanceof mini.Option,
		option instanceof coreMini.Enum,
	];

	// Then: it is all of them, so mini functions accept it
	assertEquals(
		classes,
		[true, true, true],
		"a main Option should be a main Option, a mini Option and a mini Enum",
	);

	assertEquals(
		mini.unwrap(option),
		VALUE,
		"a mini function should accept a main Option",
	);
});

Deno.test("Option methods returning Option return main Options", () => {
	// Given: a main Some and a mini None
	/** The inner value of the nested Some. */
	const INNER = 3;

	const some = Some(2);
	const miniNone = mini.None<number>();

	// When: combining them through methods and wrappers
	const ored = miniNone instanceof Option ? undefined : some.and(miniNone);
	const flat = Some(Some(INNER)).flatten();

	// Then: results are main Options even when mini returned a mini one
	assertInstanceOf(
		ored,
		Option,
		"and() with a mini Option should return a main Option",
	);

	assertInstanceOf(flat, Option, "flatten() should return a main Option");

	assertEquals(
		flat.unwrap(),
		INNER,
		"flatten() should surface the inner value",
	);
});

Deno.test("Option methods returning self keep its identity", () => {
	// Given: a main Some
	/** The value the Some holds, which the inspector sees. */
	const VALUE = 5;

	const option = Some(VALUE);
	const seen: number[] = [];

	// When: inspecting it
	const inspected = option.inspect((value) => seen.push(value));

	// Then: the same instance comes back
	assertStrictEquals(
		inspected,
		option,
		"inspect() should return the same instance",
	);

	assertEquals(seen, [VALUE], "inspect() should see the value once");
});

Deno.test("Option.okOr returns a main Result", () => {
	// Given: a main Some and a main None
	/** The error okOr() is given, whose length the Err maps to. */
	const MISSING = "missing";

	const some = Some(4);
	const none = None<number>();

	// When: converting them to Results and chaining a Result method
	const ok = some.okOr(MISSING).map((n) => n * 10);
	const err = none.okOr(MISSING).mapErr((e) => e.length);

	// Then: the conversions chain as main Results
	assertInstanceOf(ok, Result, "okOr() should return a main Result");

	assertEquals(
		ok.unwrap(),
		40,
		"okOr() of a Some should be an Ok whose map() runs",
	);

	assertEquals(
		err.unwrapErr(),
		MISSING.length,
		"okOr() of a None should be an Err whose mapErr() runs",
	);
});

Deno.test("Option mutating methods mutate the receiver", () => {
	// Given: a main None
	/** The value getOrInsert() inserts. */
	const INSERTED = 7;

	const option = None<number>();

	// When: inserting a value, then taking it back out
	const inserted = option.getOrInsert(INSERTED);
	const taken = option.take();

	// Then: the receiver changed in place, and take returned a main Option
	assertEquals(
		inserted,
		INSERTED,
		"getOrInsert() of a None should return the inserted value",
	);

	assertInstanceOf(taken, Option, "take() should return a main Option");

	assertEquals(
		taken.unwrap(),
		INSERTED,
		"take() should return the value getOrInsert() put in",
	);

	assertEquals(option.isNone(), true, "take() should leave the receiver None");
});

Deno.test("a main view of a mini Option shares its state", () => {
	// Given: a mini Some returned through a main method
	/** The value the mini Some holds. */
	const VALUE = 1;

	const miniOption = mini.Some(VALUE);
	const view = None<number>().or(miniOption);

	// When: taking the value out through the main view
	const taken = view.take();

	// Then: the mini source was emptied too, and the view is a main Option
	assertInstanceOf(
		view,
		Option,
		"or() with a mini Option should return a main Option",
	);

	assertEquals(
		taken.unwrap(),
		VALUE,
		"take() through the view should return the mini Option's value",
	);

	assertEquals(
		mini.isNone(miniOption),
		true,
		"take() through the view should empty the mini source",
	);
});

Deno.test("unzip returns a tuple of main Options", () => {
	// Given: a main Some holding a pair
	const pair = Some<[number, string]>([1, "a"]);

	// When: unzipping it and chaining on each half
	const [first, second] = pair.unzip();

	// Then: both halves are main Options that chain
	assertInstanceOf(first, Option, "unzip()'s first half should be main");

	assertInstanceOf(second, Option, "unzip()'s second half should be main");

	assertEquals(
		first.map((n) => n + 1).unwrap(),
		2,
		"the first half should chain on the pair's first element",
	);

	assertEquals(
		second.map((s) => s.toUpperCase()).unwrap(),
		"A",
		"the second half should chain on the pair's second element",
	);
});

Deno.test("maybe returns a main Option that chains", () => {
	// Given: a present value and an absent one
	/** The fallback when the chain is empty. */
	const FALLBACK = -1;

	const present: number | null = 0;
	const absent: number | null = null;

	// When: wrapping each with main maybe and chaining on it
	const some = maybe(present);
	const none = maybe(absent);

	// Then: both are main Options and the chain runs
	assertInstanceOf(some, Option, "maybe() of a present value should be main");

	assertInstanceOf(none, Option, "maybe() of null should be main");

	assertEquals(
		some.map((n) => n + 1).unwrapOr(FALLBACK),
		present + 1,
		"maybe() of a present zero should be a Some that maps",
	);

	assertEquals(
		none.map((n) => n + 1).unwrapOr(FALLBACK),
		FALLBACK,
		"maybe() of null should be a None that falls back",
	);
});

Deno.test("transpose returns a main Result holding a main Option", () => {
	// Given: a main Some of an Ok and a main Some of an Err
	/** The Err's error, which transpose() propagates. */
	const BAD = "bad";

	const okInside = Some(Ok<number, string>(5));
	const errInside = Some(Err<number, string>(BAD));

	// When: transposing them and chaining through both layers
	const transposed = okInside.transpose();
	const inner = transposed.unwrap();

	// Then: the Result and the Option inside it are both main
	assertInstanceOf(transposed, Result, "transpose() should return main Result");

	assertInstanceOf(inner, Option, "the transposed Ok should hold main Option");

	assertEquals(
		inner.map((n) => n * 2).unwrap(),
		10,
		"the Option inside the Ok should chain on the value",
	);

	assertEquals(
		errInside.transpose().unwrapErr(),
		BAD,
		"transpose() of Some(Err(e)) should be Err(e)",
	);
});

Deno.test("main isSome() narrows to Some and keeps a main Option<T>", async (t) => {
	await t.step(
		"the guarded option matches on Some alone and keeps its methods",
		() => {
			// Given: a main Option typed as either variant
			/** The value the Some holds. */
			const VALUE = 42;

			const option: Option<number> = Some(VALUE);

			// When: guarding it with isSome()
			if (option.isSome()) {
				// Then: only the Some arm is required, the payload is a number,
				// and main methods still chain
				const value = coreMini.match(option)({ Some: (n) => n });
				assertType<IsExact<typeof value, number>>(true);

				assertEquals(
					option.map((n) => n + 1).unwrap(),
					VALUE + 1,
					"a guarded main Some should keep its methods",
				);
			} else {
				unreachable("isSome() of a Some should take the guarded branch");
			}
		},
	);

	await t.step("an unguarded option needs the None arm too", () => {
		// Given: a main Option typed as either variant
		/** The value the Some holds, which its Some arm returns. */
		const VALUE = 42;

		const option: Option<number> = Some(VALUE);

		// When: matching it with only a Some arm
		// @ts-expect-error: the None arm is missing
		const value = coreMini.match(option)({ Some: (n: number) => n });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			VALUE,
			"the Some arm should still run at runtime for a Some",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Option typed as either variant
		const option: Option<number> = None();

		// When: the guard fails
		if (option.isSome()) {
			unreachable("isSome() of a None should take the else branch");
		} else {
			// Then: the option keeps its declared type
			assertType<IsExact<typeof option, Option<number>>>(true);
		}
	});
});

Deno.test("main isSomeAnd() narrows to Some and a main Option<U>", async (t) => {
	await t.step("a type-guard predicate narrows the payload", () => {
		// Given: a main Option whose value may be a string or a number
		/** The number the Some holds, which the guard accepts. */
		const VALUE = 42;

		const option: Option<string | number> = Some(VALUE);

		// When: guarding it with a guard for numbers
		if (option.isSomeAnd((x): x is number => typeof x === "number")) {
			// Then: only the Some arm is required, and it is a main Option<number>
			const value = coreMini.match(option)({ Some: (n) => n });
			assertType<IsExact<typeof value, number>>(true);
			const narrowed: Option<number> = option;

			assertEquals(
				narrowed.map((n) => n + 1).unwrap(),
				VALUE + 1,
				"a guarded main Some should be a main Option of the number",
			);
		} else {
			unreachable(
				"isSomeAnd() of a Some number with a number guard should take the guarded branch",
			);
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Option holding a string
		const option: Option<string | number> = Some("hello");

		// When: the numeric guard fails
		if (option.isSomeAnd((x): x is number => typeof x === "number")) {
			unreachable(
				"isSomeAnd() of a Some string with a number guard should take the else branch",
			);
		} else {
			// Then: the option keeps its declared type
			assertType<IsExact<typeof option, Option<string | number>>>(true);
		}
	});
});

Deno.test("main isNone() narrows to None and to a main Option<never>", async (t) => {
	await t.step(
		"the guarded option matches on None alone and fits any Option",
		() => {
			// Given: a main Option typed as either variant
			/** What the None arm returns. */
			const EMPTY = "empty";

			const option: Option<number> = None();

			// When: guarding it with isNone()
			if (option.isNone()) {
				// Then: only the None arm is required, and it is a main Option of any type
				assertEquals(
					coreMini.match(option)({ None: () => EMPTY }),
					EMPTY,
					"a match on a guarded None should run its None arm",
				);
				const other: Option<string> = option;

				assertEquals(
					other.map((s) => s.length).isNone(),
					true,
					"a guarded None should fit an Option of any type and stay None",
				);
			} else {
				unreachable("isNone() of a None should take the guarded branch");
			}
		},
	);

	await t.step("an unguarded option needs the Some arm too", () => {
		// Given: a main Option typed as either variant
		/** What the None arm returns. */
		const EMPTY = "empty";

		const option: Option<number> = None();

		// When: matching it with only a None arm
		// @ts-expect-error: the Some arm is missing
		const label = coreMini.match(option)({ None: () => EMPTY });

		// Then: the match is rejected at compile time
		assertEquals(
			label,
			EMPTY,
			"the None arm should still run at runtime for a None",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Option typed as either variant
		const option: Option<number> = Some(42);

		// When: the guard fails
		if (option.isNone()) {
			unreachable("isNone() of a Some should take the else branch");
		} else {
			// Then: the option keeps its declared type
			assertType<IsExact<typeof option, Option<number>>>(true);
		}
	});
});

Deno.test("receiver-constrained methods exist only for their receiver's shape", async (t) => {
	await t.step("flatten() needs an Option of an Option", () => {
		// Given: a nested Option and a plain one
		const nested = Some(Some(1));
		const plain = Some(1);

		// When: flattening the nested one
		const flat = nested.flatten();

		// Then: it flattens to a main Option<number>, and the plain one can't be flattened
		assertType<IsExact<typeof flat, Option<number>>>(true);

		assertEquals(flat.unwrap(), 1, "flatten() should surface the inner value");
		// @ts-expect-error: flatten's this is an Option of an Option
		const misuse = (): unknown => plain.flatten();

		assertEquals(
			typeof misuse,
			"function",
			"the ill-typed flatten() call should only be built, never run",
		);
	});

	await t.step("transpose() needs an Option of a Result", () => {
		// Given: an Option of a Result and an Option of a number
		const ofResult = Some(Ok<number, string>(2));
		const plain = Some(2);

		// When: transposing the Option of a Result
		const transposed = ofResult.transpose();

		// Then: it is typed as a Result of an Option, and the plain one can't be transposed
		assertType<IsExact<typeof transposed, Result<Option<number>, string>>>(
			true,
		);
		// @ts-expect-error: transpose's this is an Option of a Result
		const misuse = (): unknown => plain.transpose();

		assertEquals(
			typeof misuse,
			"function",
			"the ill-typed transpose() call should only be built, never run",
		);
	});

	await t.step("unzip() needs an Option of a pair", () => {
		// Given: an Option of a pair and an Option of a number
		const pair = Some<[number, string]>([1, "a"]);
		const plain = Some(1);

		// When: unzipping the pair
		const halves = pair.unzip();

		// Then: it is typed as a pair of Options, and the plain one can't be unzipped
		assertType<
			IsExact<typeof halves, [first: Option<number>, second: Option<string>]>
		>(true);
		// @ts-expect-error: unzip's this is an Option of a pair
		const misuse = (): unknown => plain.unzip();

		assertEquals(
			typeof misuse,
			"function",
			"the ill-typed unzip() call should only be built, never run",
		);
	});
});

Deno.test("main Option stays covariant with receiver-constrained methods", () => {
	// Given: an Option of an Option of a literal type
	/** The literal inside the nested Option. */
	const LITERAL = "a";

	const narrow: Option<Option<"a">> = Some(Some(LITERAL));

	// When: widening it to an Option of an Option of a string
	const wide: Option<Option<string>> = narrow;

	// Then: the widened Option still flattens
	assertEquals(
		wide.flatten().unwrap(),
		LITERAL,
		"a widened nested Option should still flatten to its literal",
	);
});

Deno.test("Option.or and Option.orElse infer the value from the receiver and the fallback together", () => {
	// Given: a None with no value type of its own, and a fallback
	/** The value the fallback holds. */
	const FALLBACK = 1;

	const fallback = Some(FALLBACK);

	// When: recovering the None, and giving a Some a None as its fallback
	const withOr = None().or(fallback);
	const withOrElse = None().orElse(() => fallback);
	const withNone = fallback.or(None());

	// Then: each is an Option of the value type that decides it
	assertType<IsExact<typeof withOr, Option<number>>>(true);
	assertType<IsExact<typeof withOrElse, Option<number>>>(true);
	assertType<IsExact<typeof withNone, Option<number>>>(true);

	assertEquals(
		[withOr.unwrap(), withOrElse.unwrap(), withNone.unwrap()],
		[FALLBACK, FALLBACK, FALLBACK],
		"each recovery should hold the only value there is",
	);

	// Then: mini infers the same value type
	const miniOr = mini.or(mini.None(), mini.Some(FALLBACK));
	assertType<IsExact<typeof miniOr, mini.Option<number>>>(true);
});

Deno.test("Option.or and Option.orElse reject a fallback of another type", () => {
	// Given: a Some of a string, and a fallback of a number
	const name = Some("Ada");
	const fallback = Some(1);

	// When: writing each with the mismatched fallback
	// @ts-expect-error: or's fallback must hold a string
	const withOr = (): unknown => name.or(fallback);
	// @ts-expect-error: orElse's fallback must hold a string
	const withOrElse = (): unknown => name.orElse(() => fallback);

	// Then: neither compiles, rather than widening to string | number
	assertEquals(
		[typeof withOr, typeof withOrElse],
		["function", "function"],
		"the mismatches should only be written, never called",
	);
});

Deno.test("Option.and and Option.andThen infer the next step's value and take the receiver's", () => {
	// Given: a Some of a number
	/** The value the next step holds. */
	const NEXT = "next";

	const count = Some(1);

	// When: following it with a step of another type
	const withAnd = count.and(Some(NEXT));
	const withAndThen = count.andThen((n) => (n > 0 ? Some(NEXT) : None()));

	// Then: each is an Option of the next step's value
	assertType<IsExact<typeof withAnd, Option<string>>>(true);
	assertType<IsExact<typeof withAndThen, Option<string>>>(true);

	assertEquals(
		[withAnd.unwrap(), withAndThen.unwrap()],
		[NEXT, NEXT],
		"each should hold the next step's value",
	);

	// When: writing a step that isn't an Option, and one that takes a string
	// @ts-expect-error: and's next step must be an Option
	const notOption = (): unknown => count.and(1);
	// @ts-expect-error: andThen's callback is handed the receiver's number
	const wrongInput = (): unknown => count.andThen((s: string) => Some(s));

	// Then: neither compiles
	assertEquals(
		[typeof notOption, typeof wrongInput],
		["function", "function"],
		"the mismatches should only be written, never called",
	);
});

Deno.test("a subclass of Option infers through or as Option does", () => {
	// Given: a subclass value that holds nothing, with no value type
	/** The value the fallback holds. */
	const FALLBACK = 1;

	class Lookup<T> extends Option<T> {}

	const missed = new Lookup<never>("None");

	// When: recovering it
	const recovered = missed.or(Some(FALLBACK));

	// Then: the fallback decides the value type
	assertType<IsExact<typeof recovered, Option<number>>>(true);

	assertEquals(
		recovered.unwrap(),
		FALLBACK,
		"a subclass receiver should recover with the fallback",
	);
});

Deno.test("Option.or and Option.orElse take an explicit value type", () => {
	// Given: a None with no value type
	/** The value the fallback holds. */
	const FALLBACK = 1;

	const none = None();

	// When: naming the value type
	const withOr = none.or<number>(Some(FALLBACK));
	const withOrElse = none.orElse<number>(() => Some(FALLBACK));

	// Then: each is an Option of it
	assertType<IsExact<typeof withOr, Option<number>>>(true);
	assertType<IsExact<typeof withOrElse, Option<number>>>(true);

	assertEquals(
		[withOr.unwrap(), withOrElse.unwrap()],
		[FALLBACK, FALLBACK],
		"each should recover with the fallback",
	);

	// When: naming andThen's, whose only type argument is the next value's
	const next = Some(FALLBACK).andThen<string>((n) => Some(String(n)));

	// Then: it is an Option of it
	assertType<IsExact<typeof next, Option<string>>>(true);
});

Deno.test("two string literals, or null, join into a union in or, as in mini", () => {
	// Given: an Option of one literal, and a fallback of another
	const a = Some<"a">("a");
	const b = Some<"b">("b");

	// When: recovering one with the other, in main and in mini
	const joined = a.or(b);
	const miniJoined = mini.or(a, b);

	// Then: TypeScript joins the literals, unlike two unrelated types
	assertType<IsExact<typeof joined, Option<"a" | "b">>>(true);
	assertType<IsExact<typeof miniJoined, mini.Option<"a" | "b">>>(true);

	// When: the fallback holds null
	const nullable = Some(1).or(Some(null));
	const miniNullable = mini.or(mini.Some(1), mini.Some(null));

	// Then: null joins too
	assertType<IsExact<typeof nullable, Option<number | null>>>(true);
	assertType<IsExact<typeof miniNullable, mini.Option<number | null>>>(true);
});

Deno.test("a union of Options takes andThen, but not or or orElse", () => {
	// Given: an Option of one of two types
	const pick = (): Option<string> | Option<number> => Some("a");
	const either = pick();

	// When: chaining it, whose type parameter the receiver doesn't share
	const chained = either.andThen((value) => Some(value));

	// Then: the value is either type
	assertType<IsExact<typeof chained, Option<string | number>>>(true);

	// When: writing a recovery of it
	// @ts-expect-error: or's value can't be both a string and a number
	const withOr = (): unknown => either.or(None());
	// @ts-expect-error: orElse's value can't be both a string and a number
	const withOrElse = (): unknown => either.orElse(() => None());

	// Then: neither compiles until the receiver has one type
	const widened: Option<string | number> = either;
	const recovered = widened.or(None());
	assertType<IsExact<typeof recovered, Option<string | number>>>(true);

	assertEquals(
		[typeof withOr, typeof withOrElse],
		["function", "function"],
		"the mismatches should only be written, never called",
	);
});

Deno.test("an Option from a conditional's two arms chains as it does in mini", () => {
	// Given: a Some and a None from a helper with no return annotation
	/** The value the Some holds. */
	const VALUE = 2;

	const arms = (some: boolean) => (some ? Some(VALUE) : None());

	// When: chaining and recovering either arm
	const doubled = arms(true).andThen((n) => Some(n * 2));
	const replaced = arms(true).and(Some("a"));
	const defaulted = arms(false).or(Some(0));
	const recovered = arms(false).orElse(() => Some(0));

	// Then: the chain holds what the Some arm supplies
	assertType<IsExact<typeof doubled, Option<number>>>(true);
	assertType<IsExact<typeof replaced, Option<string>>>(true);
	assertType<IsExact<typeof defaulted, Option<number>>>(true);
	assertType<IsExact<typeof recovered, Option<number>>>(true);

	assertEquals(
		doubled.unwrap(),
		VALUE * 2,
		"the Some arm should run the next step",
	);
});

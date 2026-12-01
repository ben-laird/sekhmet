/**
 * What main `Option.or` and `Option.orElse` accept, and the exact type they
 * return: the receiver's type is kept, and a fallback supplies it only where
 * the receiver's is `never`. So a call never makes a union.
 */

import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Decided } from "../../decided/mod.ts";
import type * as mini from "../mini/mod.ts";
import { None, type Option, Some } from "./mod.ts";

/** What a drawing holds: a type a fallback's literal must fit. */
type Shape =
	| { readonly kind: "circle"; readonly radius: number }
	| { readonly kind: "square"; readonly side: number };
// {}

/** A missing file. */
class Missing extends Error {}

/** A slow file, which has everything {@link Missing} has. */
class Timeout extends Error {
	/** How long was waited */
	readonly ms = 1;
}

/** A lookup's error: nothing has the id. */
interface NotFound {
	/** The id looked up */
	readonly id: string;
}

/** A lookup's error: the caller may not read it. */
interface Denied {
	/** Who asked */
	readonly user: string;
}

/** A reading, or nothing, as a helper with no annotation returns it. */
const reading = (found: boolean) => (found ? Some(1) : None());

/**
 * Whether two types are one, as `IsExact` asks of types that no type parameter
 * is in: it maps over a type's members, which it can't do to a generic one's.
 */
type Same<A, B> =
	(<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2
		? true
		: false;

/** What the generic helpers below build their chains from. */
interface Parts<T> {
	/** The receiver */
	readonly option: Option<T>;
	/** A fallback declared to hold the value's type */
	readonly other: Option<T>;
	/** One from a callback */
	readonly next: () => Option<T>;
	/** Which arm a ternary takes */
	readonly ready: boolean;
}

/** `any`, as untyped code hands it over. */
type Any = ReturnType<typeof JSON.parse>;

Deno.test("a fallback supplies the type of a receiver that has none", () => {
	// Given: a None, and one narrowed from an Option
	/** What the fallback holds. */
	const FALLBACK = "a";

	const narrowed: Option<number> = None();

	// When: recovering each
	const withOr = None().or(Some(FALLBACK));
	const withOrElse = None().orElse(() => Some(FALLBACK));

	// Then: the fallback decides
	assertType<IsExact<typeof withOr, Option<string>>>(true);
	assertType<IsExact<typeof withOrElse, Option<string>>>(true);

	assertEquals(
		[withOr.unwrap(), withOrElse.unwrap()],
		[FALLBACK, FALLBACK],
		"each should hold the fallback's value",
	);

	// Then: a receiver known to be None has no type left either
	if (narrowed.isNone()) {
		const replaced = narrowed.or(Some(FALLBACK));
		assertType<IsExact<typeof replaced, Option<string>>>(true);
	}

	// Then: a None falls back to a None
	const nothing = None().or(None());
	assertType<IsExact<typeof nothing, Option<never>>>(true);
});

Deno.test("a receiver's type is kept, whatever the fallback could have inferred", () => {
	// Given: receivers whose types say more than a fallback's literal does
	const counts: Option<Map<string, number>> = None();
	const named: Option<{ id: number; name?: string }> = None();
	const mode: Option<"on" | "off"> = None();
	const shape: Option<Shape> = None();
	const pair: Option<[number, string]> = None();
	const record: Option<Record<string, number>> = None();

	// When: falling back to each, by value and by callback
	const emptied = counts.or(Some(new Map()));
	const emptiedLater = counts.orElse(() => Some(new Map()));
	const anonymous = named.or(Some({ id: 1 }));
	const off = mode.or(Some("off"));
	const offLater = mode.orElse(() =>
		reading(true).isSome() ? Some("off") : None(),
	);
	const circle = shape.or(Some({ kind: "circle", radius: 1 }));
	const circleLater = shape.orElse(() => Some({ kind: "circle", radius: 1 }));
	const tuple = pair.orElse(() => Some([1, "a"]));
	const counted = record.or(Some({ a: 1 }));

	// Then: each result is exactly the receiver's type
	assertType<IsExact<typeof emptied, Option<Map<string, number>>>>(true);
	assertType<IsExact<typeof emptiedLater, Option<Map<string, number>>>>(true);
	assertType<IsExact<typeof anonymous, Option<{ id: number; name?: string }>>>(
		true,
	);
	assertType<IsExact<typeof off, Option<"on" | "off">>>(true);
	assertType<IsExact<typeof offLater, Option<"on" | "off">>>(true);
	assertType<IsExact<typeof circle, Option<Shape>>>(true);
	assertType<IsExact<typeof circleLater, Option<Shape>>>(true);
	assertType<IsExact<typeof tuple, Option<[number, string]>>>(true);
	assertType<IsExact<typeof counted, Option<Record<string, number>>>>(true);

	// Then: a negative control, since IsExact tells any apart
	assertType<IsExact<typeof emptied, Option<Map<Any, Any>>>>(false);
});

Deno.test("a fallback of another type is rejected, never joined", () => {
	// Given: receivers of one type each
	const count = Some(1);
	const letter = Some<"a">("a");
	const mode: Option<"on" | "off"> = None();
	const shape: Option<Shape> = None();
	const timeout = Some(new Timeout());
	const unknowns: Option<unknown> = None();

	// When: writing a fallback that doesn't fit each
	const calls = [
		// @ts-expect-error: a string isn't a number
		(): unknown => count.or(Some("a")),
		// @ts-expect-error: nor is one from a callback
		(): unknown => count.orElse(() => Some("a")),
		// @ts-expect-error: null isn't a number
		(): unknown => count.or(Some(null)),
		// @ts-expect-error: undefined isn't a number
		(): unknown => count.orElse(() => Some(undefined)),
		// @ts-expect-error: "b" isn't "a"
		(): unknown => letter.or(Some<"b">("b")),
		// @ts-expect-error: a misspelled mode
		(): unknown => mode.orElse(() => Some("oof")),
		// @ts-expect-error: a misspelled variant
		(): unknown => shape.or(Some({ kind: "circel", radius: 1 })),
		// @ts-expect-error: a misspelled variant from a callback
		(): unknown => shape.orElse(() => Some({ kind: "circel", radius: 1 })),
		// @ts-expect-error: a Missing has no ms, though a Timeout fits a Missing
		(): unknown => timeout.or(Some(new Missing())),
		// @ts-expect-error: an unknown may not be a number
		(): unknown => count.or(unknowns),
		// @ts-expect-error: an annotation on the result doesn't widen the receiver
		(): Option<number | null> => count.or(Some(null)),
	];

	// Then: none compiles
	assertEquals(calls.length, 11, "each mismatch should only be written");

	// Then: a fallback that fits a wider receiver is accepted, and the
	// receiver's type kept
	const missing = Some(new Missing()).or(Some(new Timeout()));
	assertType<IsExact<typeof missing, Option<Missing>>>(true);

	const nullable = Some<number | null>(1).or(Some(null));
	assertType<IsExact<typeof nullable, Option<number | null>>>(true);
});

Deno.test("a fallback's declared union is kept whole where the receiver has no type", async (t) => {
	// Given: a None, and an Option known to be one
	const known: Option<boolean> = None();

	await t.step("two unrelated classes", () => {
		// Given: a fallback declared to hold either
		const declared = None<NotFound | Denied>();

		// When: it recovers a None, by value, by callback and by name
		const withOr = None().or(declared);
		const withOrElse = None().orElse(() => declared);
		const byName = None().orElse((): Option<NotFound | Denied> => declared);
		const narrowed = known.isNone() ? known.or(declared) : declared;

		// Then: the result holds either
		assertType<IsExact<typeof withOr, Option<NotFound | Denied>>>(true);
		assertType<IsExact<typeof withOrElse, Option<NotFound | Denied>>>(true);
		assertType<IsExact<typeof byName, Option<NotFound | Denied>>>(true);
		assertType<IsExact<typeof narrowed, Option<NotFound | Denied>>>(true);

		// When: a fallback of it follows
		const again = withOr.or(declared).orElse(() => declared);

		// Then: it fits
		assertType<IsExact<typeof again, Option<NotFound | Denied>>>(true);

		assertEquals(again.isNone(), true, "nothing should be held");
	});

	await t.step("two where Timeout fits Missing", () => {
		// Given: a fallback declared to hold either
		const declared = None<Missing | Timeout>();

		// When: it recovers a None, by value, by callback and by name
		const withOr = None().or(declared);
		const withOrElse = None().orElse(() => declared);
		const byName = None().orElse((): Option<Missing | Timeout> => declared);
		const narrowed = known.isNone() ? known.or(declared) : declared;

		// Then: the result holds either
		assertType<IsExact<typeof withOr, Option<Missing | Timeout>>>(true);
		assertType<IsExact<typeof withOrElse, Option<Missing | Timeout>>>(true);
		assertType<IsExact<typeof byName, Option<Missing | Timeout>>>(true);
		assertType<IsExact<typeof narrowed, Option<Missing | Timeout>>>(true);

		// When: a fallback of it follows
		const again = withOr.or(declared).orElse(() => declared);

		// Then: it fits
		assertType<IsExact<typeof again, Option<Missing | Timeout>>>(true);

		assertEquals(again.isNone(), true, "nothing should be held");
	});

	await t.step("two tagged objects", () => {
		// Given: a fallback declared to hold either
		const declared = None<Shape>();

		// When: it recovers a None, by value, by callback and by name
		const withOr = None().or(declared);
		const withOrElse = None().orElse(() => declared);
		const byName = None().orElse((): Option<Shape> => declared);
		const narrowed = known.isNone() ? known.or(declared) : declared;

		// Then: the result holds either
		assertType<IsExact<typeof withOr, Option<Shape>>>(true);
		assertType<IsExact<typeof withOrElse, Option<Shape>>>(true);
		assertType<IsExact<typeof byName, Option<Shape>>>(true);
		assertType<IsExact<typeof narrowed, Option<Shape>>>(true);

		// When: a fallback of it follows
		const again = withOr.or(declared).orElse(() => declared);

		// Then: it fits
		assertType<IsExact<typeof again, Option<Shape>>>(true);

		assertEquals(again.isNone(), true, "nothing should be held");
	});

	await t.step("primitives of several kinds", () => {
		// Given: a fallback declared to hold either
		const declared = None<string | number | null>();

		// When: it recovers a None, by value, by callback and by name
		const withOr = None().or(declared);
		const withOrElse = None().orElse(() => declared);
		const byName = None().orElse(
			(): Option<string | number | null> => declared,
		);
		const narrowed = known.isNone() ? known.or(declared) : declared;

		// Then: the result holds either
		assertType<IsExact<typeof withOr, Option<string | number | null>>>(true);
		assertType<IsExact<typeof withOrElse, Option<string | number | null>>>(
			true,
		);
		assertType<IsExact<typeof byName, Option<string | number | null>>>(true);
		assertType<IsExact<typeof narrowed, Option<string | number | null>>>(true);

		// When: a fallback of it follows
		const again = withOr.or(declared).orElse(() => declared);

		// Then: it fits
		assertType<IsExact<typeof again, Option<string | number | null>>>(true);

		assertEquals(again.isNone(), true, "nothing should be held");
	});

	await t.step("tuples", () => {
		// Given: a fallback declared to hold either
		const declared = None<[number] | [string, string]>();

		// When: it recovers a None, by value, by callback and by name
		const withOr = None().or(declared);
		const withOrElse = None().orElse(() => declared);
		const byName = None().orElse(
			(): Option<[number] | [string, string]> => declared,
		);
		const narrowed = known.isNone() ? known.or(declared) : declared;

		// Then: the result holds either
		assertType<IsExact<typeof withOr, Option<[number] | [string, string]>>>(
			true,
		);
		assertType<IsExact<typeof withOrElse, Option<[number] | [string, string]>>>(
			true,
		);
		assertType<IsExact<typeof byName, Option<[number] | [string, string]>>>(
			true,
		);
		assertType<IsExact<typeof narrowed, Option<[number] | [string, string]>>>(
			true,
		);

		// When: a fallback of it follows
		const again = withOr.or(declared).orElse(() => declared);

		// Then: it fits
		assertType<IsExact<typeof again, Option<[number] | [string, string]>>>(
			true,
		);

		assertEquals(again.isNone(), true, "nothing should be held");
	});
});

Deno.test("a fallback whose own type nothing fixes takes the receiver's", () => {
	// Given: a generic fallback
	const none = <T>(): Option<T> => None();

	// When: it recovers a None, then a fallback of a number follows
	const nothing = None().or(none());
	const nothingLater = None().orElse(() => none());
	const count = nothing.or(Some(1));

	// Then: it supplies no type, so the number is the first to
	assertType<IsExact<typeof nothing, Option<never>>>(true);
	assertType<IsExact<typeof nothingLater, Option<never>>>(true);
	assertType<IsExact<typeof count, Option<number>>>(true);

	assertEquals(count.unwrap(), 1, "the first value should be held");

	// When: one of a string follows
	// @ts-expect-error: the chain holds a number
	const mismatched = (): unknown => count.or(Some("a"));

	// Then: it doesn't compile
	assertEquals(typeof mismatched, "function", "it should only be written");

	// Then: a receiver that has a type keeps it, passed by name too
	const kept = Some(1).or(none());
	const keptLater = Some(1).orElse(none);
	assertType<IsExact<typeof kept, Option<number>>>(true);
	assertType<IsExact<typeof keptLater, Option<number>>>(true);
});

Deno.test("a conditional's two arms, and narrowed receivers, keep their type", () => {
	// Given: an Option from a helper with no annotation
	const arms = reading(false);

	// When: recovering and chaining it
	const withOr = arms.or(Some(0));
	const withOrElse = arms.orElse(() => Some(0));
	const withArms = arms.orElse(() => reading(true));
	const withNone = arms.or(None());
	const withAnd = arms.and(Some("a"));
	const withAndThen = arms.andThen((n) => Some(n * 2));

	// Then: the Some arm decides
	assertType<IsExact<typeof withOr, Option<number>>>(true);
	assertType<IsExact<typeof withOrElse, Option<number>>>(true);
	assertType<IsExact<typeof withArms, Option<number>>>(true);
	assertType<IsExact<typeof withNone, Option<number>>>(true);
	assertType<IsExact<typeof withAnd, Option<string>>>(true);
	assertType<IsExact<typeof withAndThen, Option<number>>>(true);

	// When: writing a fallback of another type
	// @ts-expect-error: the Some arm holds a number
	const mismatched = (): unknown => arms.or(Some("a"));

	assertEquals(typeof mismatched, "function", "it should only be written");

	// Then: a receiver that a predicate narrowed keeps its value's type
	const count: Option<number> = Some(1);
	if (count.isSome()) {
		const kept = count.or(Some(2));
		assertType<IsExact<typeof kept, Option<number>>>(true);
		// @ts-expect-error: a Some of a number still holds a number
		const replaced = (): unknown => count.or(Some("a"));

		assertEquals(typeof replaced, "function", "it should only be written");
	}
	if (count.isSomeAnd((n): n is 1 => n === 1)) {
		const kept = count.or(Some(1));
		assertType<IsExact<typeof kept, Option<1>>>(true);
		// @ts-expect-error: known to be a 1, it doesn't fall back to a 2
		const replaced = (): unknown => count.or(Some(2));

		assertEquals(typeof replaced, "function", "it should only be written");
	}
	if (!count.isSome()) {
		const kept = count.or(Some(2));
		assertType<IsExact<typeof kept, Option<number>>>(true);
	}
});

Deno.test("an any or unknown argument doesn't change the receiver's type", () => {
	// Given: a receiver with a type, one with none, and an Option<any>
	const count = Some(1);
	const anything: Option<Any> = Some("a");

	// When: falling back to the any, and from it
	const kept = count.or(anything);
	const keptLater = count.orElse(() => anything);
	const open = None().or(anything);
	const fromAny = anything.or(Some(1));
	const fromUnknown = Some<unknown>(1).or(Some("a"));

	// Then: only the receiver with no type takes it
	assertType<IsExact<typeof kept, Option<number>>>(true);
	assertType<IsExact<typeof keptLater, Option<number>>>(true);
	assertType<IsExact<typeof open, Option<Any>>>(true);
	assertType<IsExact<typeof fromAny, Option<Any>>>(true);
	assertType<IsExact<typeof fromUnknown, Option<unknown>>>(true);
});

Deno.test("code generic over an Option's type chains, and returns without an annotation", () => {
	// Given: helpers generic over the value
	/** What the fallbacks hold. */
	const FALLBACK = 1;

	const orElseTwice = <T>(
		option: Option<T>,
		next: () => Option<T>,
	): Option<T> => option.orElse(next).orElse(next);
	const orValue = <T>(option: Option<T>, value: T): Option<T> => {
		return option
			.or(Some(value))
			.andThen((held) => Some(held))
			.or(option);
	};
	const inferred = <T>(option: Option<T>, next: mini.Option<T>) => {
		return option.or(next).or(next);
	};

	// When: calling them, and naming the inferred one's result
	const annotated = <T>(option: Option<T>, next: Option<T>): Option<T> => {
		return inferred(option, next);
	};
	const results = [
		orElseTwice(None<number>(), () => Some(FALLBACK)),
		orValue(None<number>(), FALLBACK),
		annotated(None<number>(), Some(FALLBACK)),
	];

	// Then: each is an Option of the value
	assertType<IsExact<typeof results, Option<number>[]>>(true);

	assertEquals(
		results.map((option) => option.unwrap()),
		[FALLBACK, FALLBACK, FALLBACK],
		"each should fall back",
	);

	// When: a fallback of another type parameter, or null, is written
	// @ts-expect-error: U isn't T
	const mixed = <T, U>(o: Option<T>, p: Option<U>): Option<T | U> => o.or(p);
	// @ts-expect-error: null isn't T
	const nulled = <T>(o: Option<T>): Option<T | null> => o.or(Some(null));

	// Then: neither compiles
	assertEquals(
		[typeof mixed, typeof nulled],
		["function", "function"],
		"each mismatch should only be written",
	);
});

Deno.test("a fallback that holds nothing leaves generic code its value", () => {
	// Given: helpers generic over the value, whose first fallback is declared
	// to hold nothing
	/** What the second fallbacks hold. */
	const FALLBACK = 1;

	const orTwice = <T>(
		option: Option<T>,
		nothing: Option<never>,
		next: Option<T>,
	): Option<T> => option.or(nothing).or(next);
	const orElseTwice = <T>(
		option: Option<T>,
		nothing: () => Option<never>,
		next: () => Option<T>,
	): Option<T> => option.orElse(nothing).orElse(next);

	// Given: one whose receiver's value is a union, and one that has none
	const orNull = <T>(
		option: Option<T | null>,
		next: Option<T>,
	): Option<T | null> => option.or(next).or(Some(null));
	const opened = <T>(option: Option<never>, next: Option<T>): Option<T> => {
		return option.or(next).or(next);
	};

	// When: calling them
	const results = [
		orTwice(None<number>(), None(), Some(FALLBACK)),
		orElseTwice(
			None<number>(),
			() => None(),
			() => Some(FALLBACK),
		),
		opened(None(), Some(FALLBACK)),
	];
	const nulled = orNull(None<number | null>(), None<number>());

	// Then: each is an Option of what its code is generic over
	assertType<IsExact<typeof results, Option<number>[]>>(true);

	assertEquals(
		results.map((option) => option.unwrap()),
		[FALLBACK, FALLBACK, FALLBACK],
		"each should fall back to the last",
	);

	assertEquals(nulled.unwrap(), null, "the last fallback should be null");

	// When: the second fallback holds another type
	const calls = [
		<T>(o: Option<T>, nothing: Option<never>): unknown => {
			// @ts-expect-error: null isn't T
			return o.or(nothing).or(Some(null));
		},
		<T, U>(o: Option<T>, nothing: Option<never>, next: Option<U>): unknown => {
			// @ts-expect-error: U isn't T
			return o.or(nothing).or(next);
		},
	];

	// Then: neither compiles
	assertEquals(calls.length, 2, "each mismatch should only be written");
});

Deno.test("a generic chain's type doesn't nest as its open steps add up", () => {
	// Given: chains generic over the value, whose every fallback holds nothing
	const chains = <T>(option: Option<T>) => {
		const ors = option.or(None()).or(None()).or(None());
		const orElses = option
			.orElse(() => None())
			.orElse(() => None())
			.orElse(() => None());
		// {}

		// Then: each type is as one step would leave it
		assertType<Same<typeof ors, Option<Decided<T, T>>>>(true);
		assertType<Same<typeof orElses, Option<Decided<T, T>>>>(true);

		// Then: negative controls, since Same tells a nested type apart
		type Doubled = Option<Decided<Decided<T, T>, Decided<T, T>>>;
		type Nested = Option<Decided<Decided<T, never>, never>>;
		// @ts-expect-error: a step doesn't name the last one's type twice
		assertType<Same<typeof orElses, Doubled>>(true);
		// @ts-expect-error: nor wrap it once more
		assertType<Same<typeof orElses, Nested>>(true);

		return [ors, orElses];
	};

	// When: running them on an Option with a type
	const results = chains(Some(1));

	// Then: each is an Option of it
	assertType<IsExact<typeof results, Option<number>[]>>(true);

	assertEquals(
		results.map((option) => option.unwrap()),
		[1, 1],
		"each should keep the value",
	);
});

Deno.test("in generic code, an open step's result goes where a declared step's does", async (t) => {
	// Given: a None, with the parts of each chain
	/** What each declared fallback holds. */
	const LAST = 2;

	const missing: Parts<number> = {
		option: None<number>(),
		other: Some(LAST),
		next: () => Some(LAST),
		ready: true,
	};

	await t.step("a variable takes one after the other", () => {
		// Given: helpers that reassign a variable, one per method
		const ors = <T>({ option, other }: Parts<T>) => {
			let chained = option.or(None());
			chained = option.or(other);

			return chained;
		};
		const orElses = <T>({ option, next }: Parts<T>) => {
			let chained = option.orElse(() => None());
			chained = option.orElse(next);

			return chained;
		};

		// When: calling them
		const results = [ors(missing), orElses(missing)];

		// Then: each ends with the declared step's result
		assertType<IsExact<typeof results, Option<number>[]>>(true);

		assertEquals(
			results.map((option) => option.unwrap()),
			[LAST, LAST],
			"each should fall back to its last step",
		);
	});

	await t.step("a loop's variable takes a declared step on itself", () => {
		// Given: helpers that chain each of a list's steps, one per method
		const ors = <T>({ option, other }: Parts<T>) => {
			let chained = option.or(None());
			for (const step of [other, other]) {
				chained = chained.or(step);
			}

			return chained;
		};
		const orElses = <T>({ option, next }: Parts<T>) => {
			let chained = option.orElse(() => None());
			for (const step of [next, next]) {
				chained = chained.orElse(step);
			}

			return chained;
		};

		// When: calling them
		const results = [ors(missing), orElses(missing)];

		// Then: each ends with the last step's result
		assertType<IsExact<typeof results, Option<number>[]>>(true);

		assertEquals(
			results.map((option) => option.unwrap()),
			[LAST, LAST],
			"each should fall back to its last step",
		);
	});

	await t.step("an array takes both", () => {
		// Given: helpers that collect both, one per method
		const ors = <T>({ option, other }: Parts<T>) => {
			const results = [option.or(None())];
			results.push(option.or(other));

			return results;
		};
		const orElses = <T>({ option, next }: Parts<T>) => {
			const results = [option.orElse(() => None())];
			results.push(option.orElse(next));

			return results;
		};

		// When: calling them
		const results = [ors(missing), orElses(missing)];

		// Then: each holds both results
		assertType<IsExact<typeof results, Option<number>[][]>>(true);

		assertEquals(
			results.map((pair) => pair.map((option) => option.isSome())),
			[
				[false, true],
				[false, true],
			],
			"each should hold the open step's result, then the declared one's",
		);
	});

	await t.step("a ternary of the two takes another step", () => {
		// Given: helpers that take a declared step or not, then another, one
		// per method
		const ors = <T>({ option, other, ready }: Parts<T>) => {
			const kept = option.or(None());

			return (ready ? kept.or(other) : kept).or(other);
		};
		const orElses = <T>({ option, next, ready }: Parts<T>) => {
			const kept = option.orElse(() => None());

			return (ready ? kept.orElse(next) : kept).orElse(next);
		};

		// When: calling them
		const results = [ors(missing), orElses(missing)];

		// Then: each ends with the last step's result
		assertType<IsExact<typeof results, Option<number>[]>>(true);

		assertEquals(
			results.map((option) => option.unwrap()),
			[LAST, LAST],
			"each should fall back to its last step",
		);
	});

	await t.step("a reduce started by an open step takes declared ones", () => {
		// Given: helpers that fold a list's steps, one per method
		const ors = <T>({ option, other }: Parts<T>) => {
			return [() => other].reduce((chained, step) => {
				return chained.or(step());
			}, option.or(None()));
		};
		const orElses = <T>({ option, next }: Parts<T>) => {
			return [next].reduce(
				(chained, step) => {
					return chained.orElse(step);
				},
				option.orElse(() => None()),
			);
		};

		// When: calling them
		const results = [ors(missing), orElses(missing)];

		// Then: each ends with the last step's result
		assertType<IsExact<typeof results, Option<number>[]>>(true);

		assertEquals(
			results.map((option) => option.unwrap()),
			[LAST, LAST],
			"each should fall back to its last step",
		);
	});

	await t.step("none of them takes another type", () => {
		// When: writing each with a step of another type
		const calls = [
			<T, U>({ option }: Parts<T>, other: Option<U>) => {
				let chained = option.or(None());
				// @ts-expect-error: U isn't T
				chained = other.or(other);

				return chained;
			},
			<T>({ option }: Parts<T>) => {
				let chained = option.orElse(() => None());
				for (const step of [() => Some(null)]) {
					// @ts-expect-error: null isn't T
					chained = chained.orElse(step);
				}

				return chained;
			},
			<T, U>({ option }: Parts<T>, other: Option<U>) => {
				const results = [option.or(None())];
				// @ts-expect-error: U isn't T
				results.push(other.or(other));

				return results;
			},
			<T, U>({ option, next, ready }: Parts<T>, other: () => Option<U>) => {
				const kept = option.orElse(() => None());

				// @ts-expect-error: U isn't T
				return (ready ? kept.orElse(next) : kept).orElse(other);
			},
			<T, U>({ option }: Parts<T>, next: () => Option<U>) => {
				return [next].reduce(
					// @ts-expect-error: U isn't T
					(chained, step) => chained.orElse(step),
					option.orElse(() => None()),
				);
			},
		];

		// Then: none compiles
		assertEquals(calls.length, 5, "each mismatch should only be written");
	});
});

Deno.test("explicit type arguments name the receiver's type, in the position they had", () => {
	// Given: a receiver with a type
	const count = Some(1);

	// When: naming it, or a wider one
	const named = count.or<number>(Some(2));
	const widened = count.or<number | null>(Some(null));
	const widenedLater = count.orElse<number | null>(() => Some(null));

	// Then: the result is what was named
	assertType<IsExact<typeof named, Option<number>>>(true);
	assertType<IsExact<typeof widened, Option<number | null>>>(true);
	assertType<IsExact<typeof widenedLater, Option<number | null>>>(true);
});

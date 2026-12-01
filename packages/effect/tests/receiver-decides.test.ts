/**
 * What main `Effect`'s `and`, `andThen`, `or` and `orElse` accept, and the
 * exact type they return: the receiver's value and error are kept, and the
 * next step supplies one only where the receiver's is `never`. The input is
 * what both steps need: a step may read more than the receiver. Exercises
 * `@sekhmet/effect`'s effect module.
 */

import { Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import type * as mini from "@sekhmet/effect/effect/mini";
import type { Decided } from "@sekhmet/enum/decided";
import * as miniResult from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";

/** What the app's effects read. */
interface Config {
	/** Where the database is */
	readonly url: string;
}

/** A config that says more. */
interface PooledConfig extends Config {
	/** How many connections to hold */
	readonly pool: number;
}

/** An open database. */
interface Database {
	/** The connection's name */
	readonly connection: string;
}

/** A lookup's error: nothing has the id. */
class NotFound {
	/** The id looked up */
	readonly id = "a";
}

/** A lookup's error: the caller may not read it. */
class Denied {
	/** Who asked */
	readonly user = "b";
}

/** A missing file. */
class Missing extends Error {}

/** A slow file, which has everything {@link Missing} has. */
class Timeout extends Error {
	/** How long was waited */
	readonly ms = 1;
}

/** What a drawing holds: a type a step's literal must fit. */
type Shape =
	| { readonly kind: "circle"; readonly radius: number }
	| { readonly kind: "square"; readonly side: number };
// {}

/** An effect that needs the config and a database. */
type NeedsBoth = Effect<Config & Database, string, NotFound>;

/** An effect that reads the url, and could miss. */
const readUrl = new Effect<Config, string, NotFound>((config) => {
	return Ready(miniResult.Ok(config.url));
});

/** An effect that reads the pooled config, and could miss. */
const readPool = new Effect<PooledConfig, string, NotFound>((config) => {
	return Ready(miniResult.Ok(String(config.pool)));
});

/** An effect that reads a database. */
const readName = new Effect<Database, string, NotFound>((database) => {
	return Ready(miniResult.Ok(database.connection));
});

/** A lookup, as a helper with no annotation returns it. */
const lookUp = (found: boolean) => {
	return found ? Success(1) : Failure(new NotFound());
};

/**
 * Whether two types are one, as `IsExact` asks of types that no type parameter
 * is in: it maps over a type's members, which it can't do to a generic one's.
 */
type Same<A, B> =
	(<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2
		? true
		: false;

/** What the generic helpers below build their chains from. */
interface Parts<I, T, E> {
	/** The receiver */
	readonly effect: Effect<I, T, E>;
	/** A value, whose `Success` leaves the error open */
	readonly value: T;
	/** An error, whose `Failure` leaves the value open */
	readonly error: E;
	/** A step declared to have both types, which reads the value */
	readonly other: Effect<T, T, E>;
	/** One that takes the value */
	readonly next: (value: T) => Effect<I, T, E>;
	/** One that reads the error */
	readonly refused: Effect<E, T, E>;
	/** One that takes the error */
	readonly rescue: (error: E) => Effect<I, T, E>;
	/** Which arm a ternary takes */
	readonly ready: boolean;
}

/** `any`, as untyped code hands it over. */
type Any = ReturnType<typeof JSON.parse>;

Deno.test("a step supplies the types of a receiver that has none", () => {
	// Given: a Success, which can't fail, and a Failure, which holds nothing

	// When: each is followed or recovered
	const followed = Success(1).andThen(() => Failure(new NotFound()));
	const followedBy = Success(1).and(Failure(new NotFound()));
	const recovered = Failure("x").orElse(() => Success(1));
	const recoveredBy = Failure("x").or(Success(1));

	// Then: the step decides what the receiver leaves open
	assertType<IsExact<typeof followed, Effect<unknown, never, NotFound>>>(true);
	assertType<IsExact<typeof followedBy, Effect<unknown, never, NotFound>>>(
		true,
	);
	assertType<IsExact<typeof recovered, Effect<unknown, number, never>>>(true);
	assertType<IsExact<typeof recoveredBy, Effect<unknown, number, never>>>(true);

	// When: the step is the one that leaves it open
	const kept = Failure(new NotFound()).andThen(() => Success(1));
	const keptValue = Success(1).orElse(() => Failure("x"));

	// Then: the receiver decides
	assertType<IsExact<typeof kept, Effect<unknown, number, NotFound>>>(true);
	assertType<IsExact<typeof keptValue, Effect<unknown, number, string>>>(true);
});

Deno.test("a chain needs the input that both of its steps read", () => {
	// Given: effects that read nothing, a config, and a config that says more

	// When: a step that reads the config follows or recovers one that reads
	// nothing
	const followed = Success("x").andThen(() => readUrl);
	const recovered = Failure("x").orElse(() => readUrl);
	const branching = Success(true).andThen((ready) => {
		return ready ? readUrl : Success("not ready");
	});
	const chained = Success("x")
		.andThen(() => Success("y"))
		.andThen(() => readUrl)
		.andThen((url) => Success(url.length));
	// {}

	// Then: the chain needs the config
	assertType<IsExact<typeof followed, Effect<Config, string, NotFound>>>(true);
	assertType<IsExact<typeof recovered, Effect<Config, string, NotFound>>>(true);
	assertType<IsExact<typeof branching, Effect<Config, string, NotFound>>>(true);
	assertType<IsExact<typeof chained, Effect<Config, number, NotFound>>>(true);

	// When: a step reads more than the receiver, or less
	const readsMore = readUrl.andThen(() => readPool);
	const recoversWithMore = readUrl.orElse(() => readPool);
	const readsLess = readPool.andThen(() => readUrl);
	const readsNothing = readUrl.andThen(() => Success(1));

	// Then: the chain needs the one that says more
	assertType<IsExact<typeof readsMore, Effect<PooledConfig, string, NotFound>>>(
		true,
	);
	assertType<
		IsExact<typeof recoversWithMore, Effect<PooledConfig, string, NotFound>>
	>(true);
	assertType<IsExact<typeof readsLess, Effect<PooledConfig, string, NotFound>>>(
		true,
	);
	assertType<IsExact<typeof readsNothing, Effect<Config, number, NotFound>>>(
		true,
	);

	// Then: less is not enough to run it on
	// @ts-expect-error: the chain reads the pool, which a Config doesn't have
	const _unsupplied: Effect<Config, string, NotFound> = readsMore;

	// When: writing a step that reads something unrelated
	const calls = [
		// @ts-expect-error: a config isn't a database
		(): unknown => readUrl.andThen(() => readName),
		// @ts-expect-error: nor is one a fallback reads
		(): unknown => readUrl.orElse(() => readName),
		// @ts-expect-error: an annotation on the result doesn't change the receiver
		(): NeedsBoth => readUrl.andThen(() => readName),
	];

	// Then: none compiles
	assertEquals(calls.length, 3, "each mismatch should only be written");

	// Then: a receiver annotated to need both takes the step
	const both: NeedsBoth = readUrl;
	const needsBoth = both.andThen(() => readName);
	assertType<IsExact<typeof needsBoth, NeedsBoth>>(true);

	// When: the receiver's input is any
	const anyInput: Effect<Any, string, NotFound> = readUrl;
	const kept = anyInput.orElse(() => Success("x"));
	const reading = anyInput.andThen(() => readName);

	// Then: a step that reads something decides it
	assertType<IsExact<typeof kept, Effect<Any, string, never>>>(true);
	assertType<IsExact<typeof reading, Effect<Database, string, NotFound>>>(true);
});

Deno.test("a receiver's type is kept, whatever the step could have inferred", () => {
	// Given: receivers whose types say more than a step's literal does
	const counts: Effect<unknown, Map<string, number>, NotFound> = Failure(
		new NotFound(),
	);
	const named: Effect<unknown, { id: number; name?: string }, NotFound> =
		Success({ id: 1 });
	const mode: Effect<unknown, "on" | "off", NotFound> = Success("on");
	const shape: Effect<unknown, Shape, NotFound> = Failure(new NotFound());
	const shapeless: Effect<unknown, number, Shape> = Success(1);
	const pair: Effect<unknown, [number, string], NotFound> = Success([1, "a"]);
	const record: Effect<unknown, Record<string, number>, NotFound> = Success({});

	// When: each is given a step
	const emptied = counts.or(Success(new Map()));
	const emptiedLater = counts.orElse(() => Success(new Map()));
	const anonymous = named.orElse(() => Success({ id: 1 }));
	const off = mode.orElse(() => Success("off"));
	const circle = shape.or(Success({ kind: "circle", radius: 1 }));
	const circleLater = shape.orElse(() => {
		return Success({ kind: "circle", radius: 1 });
	});
	const square = shapeless.andThen((side) => {
		return side > 0 ? Success("a") : Failure({ kind: "square", side });
	});
	const tuple = pair.orElse(() => Success([1, "a"]));
	const counted = record.or(Success({ a: 1 }));

	// Then: each result has exactly the receiver's type
	assertType<
		IsExact<typeof emptied, Effect<unknown, Map<string, number>, never>>
	>(true);
	assertType<
		IsExact<typeof emptiedLater, Effect<unknown, Map<string, number>, never>>
	>(true);
	assertType<
		IsExact<
			typeof anonymous,
			Effect<unknown, { id: number; name?: string }, never>
		>
	>(true);
	assertType<IsExact<typeof off, Effect<unknown, "on" | "off", never>>>(true);
	assertType<IsExact<typeof circle, Effect<unknown, Shape, never>>>(true);
	assertType<IsExact<typeof circleLater, Effect<unknown, Shape, never>>>(true);
	assertType<IsExact<typeof square, Effect<unknown, string, Shape>>>(true);
	assertType<IsExact<typeof tuple, Effect<unknown, [number, string], never>>>(
		true,
	);
	assertType<
		IsExact<typeof counted, Effect<unknown, Record<string, number>, never>>
	>(true);

	// Then: a negative control, since IsExact tells any apart
	assertType<IsExact<typeof emptied, Effect<unknown, Map<Any, Any>, never>>>(
		false,
	);
});

Deno.test("a step of another value or error is rejected, never joined", () => {
	// Given: receivers of one value and one error each
	const missing = Success<number, "missing">(1);
	const mode: Effect<unknown, "on" | "off", NotFound> = Success("on");
	const shape: Effect<unknown, Shape, NotFound> = Failure(new NotFound());
	const timeout = Failure<number, Timeout>(new Timeout());
	const refuseEmpty = (url: string) => {
		return url === "" ? Failure(new Denied()) : Success(1);
	};
	type Nullable = Effect<Config, string | null, never>;

	// When: writing a step that doesn't fit each
	const calls = [
		// @ts-expect-error: a Denied isn't a NotFound
		(): unknown => readUrl.andThen(() => Failure(new Denied())),
		// @ts-expect-error: nor is one that and's step fails with
		(): unknown => readUrl.and(Failure(new Denied())),
		// @ts-expect-error: nor is one arm of a callback's
		(): unknown => readUrl.andThen(refuseEmpty),
		// @ts-expect-error: "denied" isn't "missing"
		(): unknown => missing.and(Success<number, "denied">(1)),
		// @ts-expect-error: nor is one from a callback
		(): unknown => missing.andThen(() => Failure("denied")),
		// @ts-expect-error: a number isn't a string
		(): unknown => readUrl.or(Success(1)),
		// @ts-expect-error: null isn't a string
		(): unknown => readUrl.or(Success(null)),
		// @ts-expect-error: undefined isn't a string
		(): unknown => readUrl.orElse(() => Success(undefined)),
		// @ts-expect-error: a misspelled mode
		(): unknown => mode.orElse(() => Success("oof")),
		// @ts-expect-error: a misspelled variant
		(): unknown => shape.or(Success({ kind: "circel", radius: 1 })),
		// @ts-expect-error: a misspelled variant from a callback
		(): unknown => shape.orElse(() => Success({ kind: "circel", radius: 1 })),
		// @ts-expect-error: a Missing has no ms, though a Timeout fits a Missing
		(): unknown => timeout.and(Failure<number, Missing>(new Missing())),
		// @ts-expect-error: an unknown may not be a string
		(): unknown => readUrl.or(Success<unknown>(1)),
		// @ts-expect-error: an annotation on the result doesn't widen the receiver
		(): Nullable => readUrl.orElse(() => Success(null)),
	];

	// Then: none compiles
	assertEquals(calls.length, 14, "each mismatch should only be written");

	// Then: a step that fits a wider receiver is accepted, and the receiver's
	// type kept
	const wider = Failure<number, Missing>(new Missing()).andThen(() => {
		return Failure<number, Timeout>(new Timeout());
	});
	assertType<IsExact<typeof wider, Effect<unknown, number, Missing>>>(true);
});

Deno.test("a step's declared union is kept whole where the receiver has no type", async (t) => {
	await t.step("two unrelated classes", () => {
		// Given: a step declared to fail with either, and one to hold either
		const fails = Success<string, NotFound | Denied, Config>("a");
		const anyInput = Success<string, NotFound | Denied>("a");
		const holds = Failure<NotFound | Denied, Denied, Config>(new Denied());
		const anyHolds = Failure<NotFound | Denied, Denied>(new Denied());

		// When: the first follows a Success, by value, by callback and by name
		const withAnd = Success(1).and(anyInput);
		const withAndThen = Success(1).andThen(() => fails);
		const byName = Success(1).andThen(
			(_: number): Effect<Config, string, NotFound | Denied> => fails,
		);
		const branching = Success(1).andThen((n) => (n > 0 ? fails : Success("b")));

		// Then: the chain fails with either
		assertType<
			IsExact<typeof withAnd, Effect<unknown, string, NotFound | Denied>>
		>(true);
		assertType<
			IsExact<typeof withAndThen, Effect<Config, string, NotFound | Denied>>
		>(true);
		assertType<
			IsExact<typeof byName, Effect<Config, string, NotFound | Denied>>
		>(true);
		assertType<
			IsExact<typeof branching, Effect<Config, string, NotFound | Denied>>
		>(true);

		// When: the second recovers a Failure
		const withOr = Failure(1).or(anyHolds);
		const withOrElse = Failure(1).orElse(() => holds);
		const orByName = Failure(1).orElse(
			(_: number): Effect<Config, NotFound | Denied, Denied> => holds,
		);

		// Then: the chain holds either
		assertType<
			IsExact<typeof withOr, Effect<unknown, NotFound | Denied, Denied>>
		>(true);
		assertType<
			IsExact<typeof withOrElse, Effect<Config, NotFound | Denied, Denied>>
		>(true);
		assertType<
			IsExact<typeof orByName, Effect<Config, NotFound | Denied, Denied>>
		>(true);

		// When: steps of each follow
		const again = withAndThen.and(anyInput).andThen(() => fails);
		const orAgain = withOrElse.or(anyHolds).orElse(() => holds);

		// Then: they fit
		assertType<
			IsExact<typeof again, Effect<Config, string, NotFound | Denied>>
		>(true);
		assertType<
			IsExact<typeof orAgain, Effect<Config, NotFound | Denied, Denied>>
		>(true);

		assertEquals(
			[again, orAgain].map((effect) => effect instanceof Effect),
			[true, true],
			"each should be a main Effect",
		);
	});

	await t.step("two where Timeout fits Missing", () => {
		// Given: a step declared to fail with either, and one to hold either
		const fails = Success<string, Missing | Timeout, Config>("a");
		const anyInput = Success<string, Missing | Timeout>("a");
		const holds = Failure<Missing | Timeout, Denied, Config>(new Denied());
		const anyHolds = Failure<Missing | Timeout, Denied>(new Denied());

		// When: the first follows a Success, by value, by callback and by name
		const withAnd = Success(1).and(anyInput);
		const withAndThen = Success(1).andThen(() => fails);
		const byName = Success(1).andThen(
			(_: number): Effect<Config, string, Missing | Timeout> => fails,
		);
		const branching = Success(1).andThen((n) => (n > 0 ? fails : Success("b")));

		// Then: the chain fails with either
		assertType<
			IsExact<typeof withAnd, Effect<unknown, string, Missing | Timeout>>
		>(true);
		assertType<
			IsExact<typeof withAndThen, Effect<Config, string, Missing | Timeout>>
		>(true);
		assertType<
			IsExact<typeof byName, Effect<Config, string, Missing | Timeout>>
		>(true);
		assertType<
			IsExact<typeof branching, Effect<Config, string, Missing | Timeout>>
		>(true);

		// When: the second recovers a Failure
		const withOr = Failure(1).or(anyHolds);
		const withOrElse = Failure(1).orElse(() => holds);
		const orByName = Failure(1).orElse(
			(_: number): Effect<Config, Missing | Timeout, Denied> => holds,
		);

		// Then: the chain holds either
		assertType<
			IsExact<typeof withOr, Effect<unknown, Missing | Timeout, Denied>>
		>(true);
		assertType<
			IsExact<typeof withOrElse, Effect<Config, Missing | Timeout, Denied>>
		>(true);
		assertType<
			IsExact<typeof orByName, Effect<Config, Missing | Timeout, Denied>>
		>(true);

		// When: steps of each follow
		const again = withAndThen.and(anyInput).andThen(() => fails);
		const orAgain = withOrElse.or(anyHolds).orElse(() => holds);

		// Then: they fit
		assertType<
			IsExact<typeof again, Effect<Config, string, Missing | Timeout>>
		>(true);
		assertType<
			IsExact<typeof orAgain, Effect<Config, Missing | Timeout, Denied>>
		>(true);

		assertEquals(
			[again, orAgain].map((effect) => effect instanceof Effect),
			[true, true],
			"each should be a main Effect",
		);
	});

	await t.step("two tagged objects", () => {
		// Given: a step declared to fail with either, and one to hold either
		const fails = Success<string, Shape, Config>("a");
		const anyInput = Success<string, Shape>("a");
		const holds = Failure<Shape, Denied, Config>(new Denied());
		const anyHolds = Failure<Shape, Denied>(new Denied());

		// When: the first follows a Success, by value, by callback and by name
		const withAnd = Success(1).and(anyInput);
		const withAndThen = Success(1).andThen(() => fails);
		const byName = Success(1).andThen(
			(_: number): Effect<Config, string, Shape> => fails,
		);
		const branching = Success(1).andThen((n) => (n > 0 ? fails : Success("b")));

		// Then: the chain fails with either
		assertType<IsExact<typeof withAnd, Effect<unknown, string, Shape>>>(true);
		assertType<IsExact<typeof withAndThen, Effect<Config, string, Shape>>>(
			true,
		);
		assertType<IsExact<typeof byName, Effect<Config, string, Shape>>>(true);
		assertType<IsExact<typeof branching, Effect<Config, string, Shape>>>(true);

		// When: the second recovers a Failure
		const withOr = Failure(1).or(anyHolds);
		const withOrElse = Failure(1).orElse(() => holds);
		const orByName = Failure(1).orElse(
			(_: number): Effect<Config, Shape, Denied> => holds,
		);

		// Then: the chain holds either
		assertType<IsExact<typeof withOr, Effect<unknown, Shape, Denied>>>(true);
		assertType<IsExact<typeof withOrElse, Effect<Config, Shape, Denied>>>(true);
		assertType<IsExact<typeof orByName, Effect<Config, Shape, Denied>>>(true);

		// When: steps of each follow
		const again = withAndThen.and(anyInput).andThen(() => fails);
		const orAgain = withOrElse.or(anyHolds).orElse(() => holds);

		// Then: they fit
		assertType<IsExact<typeof again, Effect<Config, string, Shape>>>(true);
		assertType<IsExact<typeof orAgain, Effect<Config, Shape, Denied>>>(true);

		assertEquals(
			[again, orAgain].map((effect) => effect instanceof Effect),
			[true, true],
			"each should be a main Effect",
		);
	});

	await t.step("primitives of several kinds", () => {
		// Given: a step declared to fail with either, and one to hold either
		const fails = Success<string, string | number | null, Config>("a");
		const anyInput = Success<string, string | number | null>("a");
		const holds = Failure<string | number | null, Denied, Config>(new Denied());
		const anyHolds = Failure<string | number | null, Denied>(new Denied());

		// When: the first follows a Success, by value, by callback and by name
		const withAnd = Success(1).and(anyInput);
		const withAndThen = Success(1).andThen(() => fails);
		const byName = Success(1).andThen(
			(_: number): Effect<Config, string, string | number | null> => fails,
		);
		const branching = Success(1).andThen((n) => (n > 0 ? fails : Success("b")));

		// Then: the chain fails with either
		assertType<
			IsExact<typeof withAnd, Effect<unknown, string, string | number | null>>
		>(true);
		assertType<
			IsExact<
				typeof withAndThen,
				Effect<Config, string, string | number | null>
			>
		>(true);
		assertType<
			IsExact<typeof byName, Effect<Config, string, string | number | null>>
		>(true);
		assertType<
			IsExact<typeof branching, Effect<Config, string, string | number | null>>
		>(true);

		// When: the second recovers a Failure
		const withOr = Failure(1).or(anyHolds);
		const withOrElse = Failure(1).orElse(() => holds);
		const orByName = Failure(1).orElse(
			(_: number): Effect<Config, string | number | null, Denied> => holds,
		);

		// Then: the chain holds either
		assertType<
			IsExact<typeof withOr, Effect<unknown, string | number | null, Denied>>
		>(true);
		assertType<
			IsExact<typeof withOrElse, Effect<Config, string | number | null, Denied>>
		>(true);
		assertType<
			IsExact<typeof orByName, Effect<Config, string | number | null, Denied>>
		>(true);

		// When: steps of each follow
		const again = withAndThen.and(anyInput).andThen(() => fails);
		const orAgain = withOrElse.or(anyHolds).orElse(() => holds);

		// Then: they fit
		assertType<
			IsExact<typeof again, Effect<Config, string, string | number | null>>
		>(true);
		assertType<
			IsExact<typeof orAgain, Effect<Config, string | number | null, Denied>>
		>(true);

		assertEquals(
			[again, orAgain].map((effect) => effect instanceof Effect),
			[true, true],
			"each should be a main Effect",
		);
	});

	await t.step("tuples", () => {
		// Given: a step declared to fail with either, and one to hold either
		const fails = Success<string, [number] | [string, string], Config>("a");
		const anyInput = Success<string, [number] | [string, string]>("a");
		const holds = Failure<[number] | [string, string], Denied, Config>(
			new Denied(),
		);
		const anyHolds = Failure<[number] | [string, string], Denied>(new Denied());

		// When: the first follows a Success, by value, by callback and by name
		const withAnd = Success(1).and(anyInput);
		const withAndThen = Success(1).andThen(() => fails);
		const byName = Success(1).andThen(
			(_: number): Effect<Config, string, [number] | [string, string]> => fails,
		);
		const branching = Success(1).andThen((n) => (n > 0 ? fails : Success("b")));

		// Then: the chain fails with either
		assertType<
			IsExact<
				typeof withAnd,
				Effect<unknown, string, [number] | [string, string]>
			>
		>(true);
		assertType<
			IsExact<
				typeof withAndThen,
				Effect<Config, string, [number] | [string, string]>
			>
		>(true);
		assertType<
			IsExact<
				typeof byName,
				Effect<Config, string, [number] | [string, string]>
			>
		>(true);
		assertType<
			IsExact<
				typeof branching,
				Effect<Config, string, [number] | [string, string]>
			>
		>(true);

		// When: the second recovers a Failure
		const withOr = Failure(1).or(anyHolds);
		const withOrElse = Failure(1).orElse(() => holds);
		const orByName = Failure(1).orElse(
			(_: number): Effect<Config, [number] | [string, string], Denied> => holds,
		);

		// Then: the chain holds either
		assertType<
			IsExact<
				typeof withOr,
				Effect<unknown, [number] | [string, string], Denied>
			>
		>(true);
		assertType<
			IsExact<
				typeof withOrElse,
				Effect<Config, [number] | [string, string], Denied>
			>
		>(true);
		assertType<
			IsExact<
				typeof orByName,
				Effect<Config, [number] | [string, string], Denied>
			>
		>(true);

		// When: steps of each follow
		const again = withAndThen.and(anyInput).andThen(() => fails);
		const orAgain = withOrElse.or(anyHolds).orElse(() => holds);

		// Then: they fit
		assertType<
			IsExact<typeof again, Effect<Config, string, [number] | [string, string]>>
		>(true);
		assertType<
			IsExact<
				typeof orAgain,
				Effect<Config, [number] | [string, string], Denied>
			>
		>(true);

		assertEquals(
			[again, orAgain].map((effect) => effect instanceof Effect),
			[true, true],
			"each should be a main Effect",
		);
	});
});

Deno.test("a step whose own type nothing fixes takes the receiver's", () => {
	// Given: a step built inline, and steps generic in what they don't use
	const succeed = <I, T, E>(value: T): Effect<I, T, E> => Success(value);
	const fail = <I, T, E>(error: E): Effect<I, T, E> => Failure(error);

	// When: they follow a Success, or recover a Failure
	const inline = Success(1).andThen(() => {
		return new Effect((config: Config) => Ready(miniResult.Ok(config.url)));
	});
	const inlineBy = Success(1).and(
		new Effect((n: number) => Ready(miniResult.Ok(String(n)))),
	);
	const followed = Success(1).andThen((n) => succeed(n));
	const branching = Success(1).andThen((n) => {
		return n > 0 ? succeed(n) : Failure(new NotFound());
	});
	const recovered = Failure("x").orElse((error) => fail(error));
	const recoveredBy = Failure("x").or(fail("y"));

	// Then: they can't fail, or hold a value, unless an arm says so
	assertType<IsExact<typeof inline, Effect<Config, string, never>>>(true);
	assertType<IsExact<typeof inlineBy, Effect<unknown, string, never>>>(true);
	assertType<IsExact<typeof followed, Effect<unknown, number, never>>>(true);
	assertType<IsExact<typeof branching, Effect<unknown, number, NotFound>>>(
		true,
	);
	assertType<IsExact<typeof recovered, Effect<unknown, never, string>>>(true);
	assertType<IsExact<typeof recoveredBy, Effect<unknown, never, string>>>(true);

	// When: steps that can fail follow
	const missing = inline.andThen(() => Failure(new NotFound()));
	const deny = () => Failure(new Denied());
	// @ts-expect-error: the chain fails with NotFound
	const mismatched = (): unknown => missing.andThen(deny);

	// Then: the first decides the error, and the second must fit it
	assertType<IsExact<typeof missing, Effect<Config, never, NotFound>>>(true);

	assertEquals(typeof mismatched, "function", "it should only be written");

	// Then: a receiver that has an error, or arms, keeps it
	const kept = readUrl.andThen((url) => succeed(url));
	const keptByName = readUrl.andThen(succeed);
	const keptArms = lookUp(true).andThen((n) => succeed(n));
	assertType<IsExact<typeof kept, Effect<Config, string, NotFound>>>(true);
	assertType<IsExact<typeof keptByName, Effect<Config, string, NotFound>>>(
		true,
	);
	assertType<IsExact<typeof keptArms, Effect<unknown, number, NotFound>>>(true);
});

Deno.test("a conditional's two arms infer exactly", () => {
	// Given: an effect from a helper with no annotation, and one with an arm
	// that reads the config
	const arms = lookUp(true);
	const mixed = (ready: boolean) => (ready ? readUrl : Success(1));

	// When: chaining and recovering it
	const chained = arms.andThen((n) => Success(n * 2));
	const failing = arms.andThen(() => Failure(new NotFound()));
	const withArms = arms.andThen(() => lookUp(false));
	const reading = arms.andThen(() => readUrl);
	const recovered = arms.orElse((error) => Success(error.id.length));
	const recoveredArms = arms.orElse(() => lookUp(false));
	const configured = mixed(true).andThen((value) => Success(value));

	// Then: each takes what the arms supply
	assertType<IsExact<typeof chained, Effect<unknown, number, NotFound>>>(true);
	assertType<IsExact<typeof failing, Effect<unknown, never, NotFound>>>(true);
	assertType<IsExact<typeof withArms, Effect<unknown, number, NotFound>>>(true);
	assertType<IsExact<typeof reading, Effect<Config, string, NotFound>>>(true);
	assertType<IsExact<typeof recovered, Effect<unknown, number, never>>>(true);
	assertType<IsExact<typeof recoveredArms, Effect<unknown, number, NotFound>>>(
		true,
	);
	assertType<
		IsExact<typeof configured, Effect<Config, string | number, NotFound>>
	>(true);

	// When: writing a step of another type
	const calls = [
		// @ts-expect-error: the Failure arm holds a NotFound
		(): unknown => arms.andThen(() => Failure(new Denied())),
		// @ts-expect-error: the Success arm holds a number
		(): unknown => arms.orElse(() => Success("a")),
	];

	// Then: neither compiles
	assertEquals(calls.length, 2, "each mismatch should only be written");
});

Deno.test("an any argument doesn't change the receiver's type", () => {
	// Given: a receiver with types, and an Effect<any, any, any>
	const anything: Effect<Any, Any, Any> = Success(1);

	// When: combining them
	const kept = readUrl.or(anything);
	const keptError = readUrl.andThen(() => anything);
	const open = Failure("x").or(Success<Any>(1));

	// Then: the any is taken only where the receiver has no type
	assertType<IsExact<typeof kept, Effect<Config, string, Any>>>(true);
	assertType<IsExact<typeof keptError, Effect<Config, Any, NotFound>>>(true);
	assertType<IsExact<typeof open, Effect<unknown, Any, never>>>(true);

	// When: the any is the receiver
	const fromAny = anything.orElse(() => Success(1));

	// Then: its any is kept
	assertType<IsExact<typeof fromAny, Effect<Any, Any, never>>>(true);
});

Deno.test("code generic over an Effect's types chains, and returns without an annotation", () => {
	// Given: helpers generic over the input, the value and the error
	const twice = <I, T, E>(
		effect: Effect<I, T, E>,
		next: (value: T) => Effect<I, T, E>,
	): Effect<I, T, E> => effect.andThen(next).andThen(next);
	const inferred = <I, T, E>(
		effect: Effect<I, T, E>,
		next: (value: T) => mini.Effect<I, T, E>,
	) => effect.andThen(next).andThen(next);
	const annotated = <I, T, E>(
		effect: Effect<I, T, E>,
		next: (value: T) => Effect<I, T, E>,
	): Effect<I, T, E> => inferred(effect, next);

	// Then: a Success or a Failure in a callback fits the generic input
	const settled = <I, T, E>(
		effect: Effect<I, T, E>,
		value: T,
	): Effect<I, T, never> => {
		return effect
			.andThen((held) => Success(held))
			.orElse((error) => Failure(error))
			.orElse(() => Success(value));
		// {}
	};
	const read = <I, T, E>(
		effect: Effect<unknown, T, E>,
		next: (value: T) => Effect<I, T, E>,
	): Effect<I, T, E> => effect.andThen(next);

	// When: calling them
	const next = (url: string): Effect<Config, string, NotFound> => {
		return Success(url);
	};
	const results = [
		twice(readUrl, next),
		annotated(readUrl, next),
		read(Success<string, NotFound>("x"), next),
	];
	const never = settled(readUrl, "none");

	// Then: each is an Effect of them
	assertType<IsExact<typeof results, Effect<Config, string, NotFound>[]>>(true);
	assertType<IsExact<typeof never, Effect<Config, string, never>>>(true);

	// When: a step fails with, or reads, another type parameter
	const otherError = <T, E, F>(
		effect: Effect<Config, T, E>,
		next: Effect<Config, T, F>,
	): unknown => {
		// @ts-expect-error: F isn't E
		return effect.andThen(() => next);
	};
	const otherInput = <I, J, T, E>(
		effect: Effect<I, T, E>,
		next: Effect<J, T, E>,
	): unknown => {
		// @ts-expect-error: J isn't I
		return effect.andThen(() => next);
	};

	// Then: neither compiles
	assertEquals(
		[typeof otherError, typeof otherInput],
		["function", "function"],
		"each mismatch should only be written",
	);
});

Deno.test("a step that can't fail, or can't succeed, leaves generic code its types", () => {
	// Given: helpers generic over the input, the value and the error, whose
	// first step is declared to have no error, or no value
	const andThenTwice = <I, T, E>(
		effect: Effect<I, T, E>,
		keep: (value: T) => Effect<I, T, never>,
		next: (value: T) => Effect<I, T, E>,
	): Effect<I, T, E> => effect.andThen(keep).andThen(next);
	const andTwice = <I, T, E>(
		effect: Effect<I, T, E>,
		kept: Effect<T, T, never>,
		next: Effect<T, T, E>,
	): Effect<I, T, E> => effect.and(kept).and(next);
	const orElseTwice = <I, T, E>(
		effect: Effect<I, T, E>,
		refuse: (error: E) => Effect<I, never, E>,
		next: (error: E) => Effect<I, T, E>,
	): Effect<I, T, E> => effect.orElse(refuse).orElse(next);
	const orTwice = <I, T, E>(
		effect: Effect<I, T, E>,
		refused: Effect<E, never, E>,
		next: Effect<E, T, E>,
	): Effect<I, T, E> => effect.or(refused).or(next);

	// When: calling them
	const named: Effect<unknown, string, NotFound> = Success("a");
	const results = [
		andThenTwice(
			readUrl,
			(url) => Success(url),
			() => readUrl,
		),
		andTwice(readUrl, Success("a"), named),
		orElseTwice(
			readUrl,
			(error) => Failure(error),
			() => readUrl,
		),
		orTwice(readUrl, Failure(new NotFound()), named),
	];

	// Then: each is an Effect of what its code is generic over
	assertType<IsExact<typeof results, Effect<Config, string, NotFound>[]>>(true);

	// When: the second step has another type
	const calls = [
		<I, T, E>(e: Effect<I, T, E>, s: Effect<I, T, never>): unknown => {
			// @ts-expect-error: a NotFound isn't E
			return e.andThen(() => s).andThen(() => Failure(new NotFound()));
		},
		<I, T, U, E>(
			e: Effect<I, T, E>,
			s: Effect<E, never, E>,
			next: Effect<E, U, E>,
		): unknown => {
			// @ts-expect-error: U isn't T
			return e.or(s).or(next);
		},
	];

	// Then: neither compiles
	assertEquals(
		[results.length, calls.length],
		[4, 2],
		"each should only be written",
	);
});

Deno.test("a generic chain's type doesn't nest as its open steps add up", () => {
	// Given: chains generic over the input, the value and the error, whose every step
	// leaves the type it shares with the receiver open
	const chains = <I, T, E>({ effect, value, error }: Parts<I, T, E>) => {
		const ands = effect
			.and(Success(value))
			.and(Success(value))
			.and(Success(value));
		const andThens = effect
			.andThen((held) => Success(held))
			.andThen((held) => Success(held))
			.andThen((held) => Success(held));
		// {}
		const ors = effect.or(Failure(error)).or(Failure(error)).or(Failure(error));
		const orElses = effect
			.orElse((held) => Failure(held))
			.orElse((held) => Failure(held))
			.orElse((held) => Failure(held));
		// {}
		const alternating = effect
			.andThen((held) => Success(held))
			.orElse((held) => Failure(held))
			.andThen((held) => Success(held))
			.orElse((held) => Failure(held));
		// {}

		// Then: each type is as one step would leave it
		type KeepsError = Effect<I, T, Decided<E, E>>;
		type KeepsValue = Effect<I, Decided<T, T>, E>;
		type KeepsBoth = Effect<I, Decided<T, T>, Decided<E, E>>;
		assertType<Same<typeof ands, KeepsError>>(true);
		assertType<Same<typeof andThens, KeepsError>>(true);
		assertType<Same<typeof ors, KeepsValue>>(true);
		assertType<Same<typeof orElses, KeepsValue>>(true);
		assertType<Same<typeof alternating, KeepsBoth>>(true);

		// Then: negative controls, since Same tells a nested type apart
		type Doubled = Effect<I, T, Decided<Decided<E, E>, Decided<E, E>>>;
		type Nested = Effect<I, T, Decided<Decided<E, never>, never>>;
		// @ts-expect-error: a step doesn't name the last one's type twice
		assertType<Same<typeof andThens, Doubled>>(true);
		// @ts-expect-error: nor wrap it once more
		assertType<Same<typeof andThens, Nested>>(true);

		return [ands, andThens, ors, orElses, alternating];
	};

	// When: building them from an effect with types
	const results = chains<Config, string, NotFound>({
		effect: readUrl,
		value: "a",
		error: new NotFound(),
		other: Success<string, NotFound>("a"),
		next: () => readUrl,
		refused: Success<string, NotFound>("a"),
		rescue: () => readUrl,
		ready: true,
	});

	// Then: each is an Effect of them
	assertType<IsExact<typeof results, Effect<Config, string, NotFound>[]>>(true);

	assertEquals(results.length, 5, "each chain should be built");
});

Deno.test("in generic code, an open step's result goes where a declared step's does", async (t) => {
	// Given: an effect, with the parts of each chain
	const parts: Parts<Config, string, NotFound> = {
		effect: readUrl,
		value: "a",
		error: new NotFound(),
		other: Success<string, NotFound>("a"),
		next: () => readUrl,
		refused: Success<string, NotFound>("a"),
		rescue: () => readUrl,
		ready: true,
	};

	await t.step("a variable takes one after the other", () => {
		// Given: helpers that reassign a variable, one per method
		const ands = <I, T, E>({ effect, value, other }: Parts<I, T, E>) => {
			let chained = effect.and(Success(value));
			chained = effect.and(other);

			return chained;
		};
		const andThens = <I, T, E>({ effect, next }: Parts<I, T, E>) => {
			let chained = effect.andThen((held) => Success(held));
			chained = effect.andThen(next);

			return chained;
		};
		const ors = <I, T, E>({ effect, error, refused }: Parts<I, T, E>) => {
			let chained = effect.or(Failure(error));
			chained = effect.or(refused);

			return chained;
		};
		const orElses = <I, T, E>({ effect, rescue }: Parts<I, T, E>) => {
			let chained = effect.orElse((held) => Failure(held));
			chained = effect.orElse(rescue);

			return chained;
		};

		// When: calling them
		const results = [ands(parts), andThens(parts), ors(parts), orElses(parts)];

		// Then: each is an effect of its parts' types
		assertType<IsExact<typeof results, Effect<Config, string, NotFound>[]>>(
			true,
		);

		assertEquals(results.length, 4, "each method should have its helper");
	});

	await t.step("a loop's variable takes a declared step on itself", () => {
		// Given: helpers that chain each of a list's steps, one per method
		const ands = <I, T, E>({ effect, value, other }: Parts<I, T, E>) => {
			let chained = effect.and(Success(value));
			for (const step of [other, other]) {
				chained = chained.and(step);
			}

			return chained;
		};
		const andThens = <I, T, E>({ effect, next }: Parts<I, T, E>) => {
			let chained = effect.andThen((held) => Success(held));
			for (const step of [next, next]) {
				chained = chained.andThen(step);
			}

			return chained;
		};
		const ors = <I, T, E>({ effect, error, refused }: Parts<I, T, E>) => {
			let chained = effect.or(Failure(error));
			for (const step of [refused, refused]) {
				chained = chained.or(step);
			}

			return chained;
		};
		const orElses = <I, T, E>({ effect, rescue }: Parts<I, T, E>) => {
			let chained = effect.orElse((held) => Failure(held));
			for (const step of [rescue, rescue]) {
				chained = chained.orElse(step);
			}

			return chained;
		};

		// When: calling them
		const results = [ands(parts), andThens(parts), ors(parts), orElses(parts)];

		// Then: each is an effect of its parts' types
		assertType<IsExact<typeof results, Effect<Config, string, NotFound>[]>>(
			true,
		);

		assertEquals(results.length, 4, "each method should have its helper");
	});

	await t.step("an array takes both", () => {
		// Given: helpers that collect both, one per method
		const ands = <I, T, E>({ effect, value, other }: Parts<I, T, E>) => {
			const results = [effect.and(Success(value))];
			results.push(effect.and(other));

			return results;
		};
		const andThens = <I, T, E>({ effect, next }: Parts<I, T, E>) => {
			const results = [effect.andThen((held) => Success(held))];
			results.push(effect.andThen(next));

			return results;
		};
		const ors = <I, T, E>({ effect, error, refused }: Parts<I, T, E>) => {
			const results = [effect.or(Failure(error))];
			results.push(effect.or(refused));

			return results;
		};
		const orElses = <I, T, E>({ effect, rescue }: Parts<I, T, E>) => {
			const results = [effect.orElse((held) => Failure(held))];
			results.push(effect.orElse(rescue));

			return results;
		};

		// When: calling them
		const results = [ands(parts), andThens(parts), ors(parts), orElses(parts)];

		// Then: each holds two effects of its parts' types
		assertType<IsExact<typeof results, Effect<Config, string, NotFound>[][]>>(
			true,
		);

		assertEquals(
			results.map((pair) => pair.length),
			[2, 2, 2, 2],
			"each should hold the open step's effect, and the declared one's",
		);
	});

	await t.step("a ternary of the two takes another step", () => {
		// Given: helpers that take a declared step or not, then another, one
		// per method
		const ands = <I, T, E>({ effect, value, other, ready }: Parts<I, T, E>) => {
			const kept = effect.and(Success(value));

			return (ready ? kept.and(other) : kept).and(other);
		};
		const andThens = <I, T, E>({ effect, next, ready }: Parts<I, T, E>) => {
			const kept = effect.andThen((held) => Success(held));

			return (ready ? kept.andThen(next) : kept).andThen(next);
		};
		const ors = <I, T, E>({
			effect,
			error,
			refused,
			ready,
		}: Parts<I, T, E>) => {
			const kept = effect.or(Failure(error));

			return (ready ? kept.or(refused) : kept).or(refused);
		};
		const orElses = <I, T, E>({ effect, rescue, ready }: Parts<I, T, E>) => {
			const kept = effect.orElse((held) => Failure(held));

			return (ready ? kept.orElse(rescue) : kept).orElse(rescue);
		};

		// When: calling them
		const results = [ands(parts), andThens(parts), ors(parts), orElses(parts)];

		// Then: each is an effect of its parts' types
		assertType<IsExact<typeof results, Effect<Config, string, NotFound>[]>>(
			true,
		);

		assertEquals(results.length, 4, "each method should have its helper");
	});

	await t.step("a reduce started by an open step takes declared ones", () => {
		// Given: helpers that fold a list's steps, one per method
		const ands = <I, T, E>({ effect, value, other }: Parts<I, T, E>) => {
			return [() => other].reduce(
				(chained, step) => {
					return chained.and(step());
				},
				effect.and(Success(value)),
			);
		};
		const andThens = <I, T, E>({ effect, next }: Parts<I, T, E>) => {
			return [next].reduce(
				(chained, step) => {
					return chained.andThen(step);
				},
				effect.andThen((held) => Success(held)),
			);
		};
		const ors = <I, T, E>({ effect, error, refused }: Parts<I, T, E>) => {
			return [() => refused].reduce(
				(chained, step) => {
					return chained.or(step());
				},
				effect.or(Failure(error)),
			);
		};
		const orElses = <I, T, E>({ effect, rescue }: Parts<I, T, E>) => {
			return [rescue].reduce(
				(chained, step) => {
					return chained.orElse(step);
				},
				effect.orElse((held) => Failure(held)),
			);
		};

		// When: calling them
		const results = [ands(parts), andThens(parts), ors(parts), orElses(parts)];

		// Then: each is an effect of its parts' types
		assertType<IsExact<typeof results, Effect<Config, string, NotFound>[]>>(
			true,
		);

		assertEquals(results.length, 4, "each method should have its helper");
	});

	await t.step("none of them takes another type", () => {
		// When: writing each with a step of another type
		const calls = [
			<I, T, E, F>(
				{ effect, value }: Parts<I, T, E>,
				other: Effect<I, T, F>,
			) => {
				let chained = effect.and(Success(value));
				// @ts-expect-error: F isn't E
				chained = other.and(Success(value));

				return chained;
			},
			<I, T, E, F>({ effect }: Parts<I, T, E>, next: () => Effect<I, T, F>) => {
				let chained = effect.andThen((held) => Success(held));
				for (const step of [next]) {
					// @ts-expect-error: F isn't E
					chained = chained.andThen(step);
				}

				return chained;
			},
			<I, T, U, E>(
				{ effect, error }: Parts<I, T, E>,
				other: Effect<I, U, E>,
			) => {
				const results = [effect.or(Failure(error))];
				// @ts-expect-error: U isn't T
				results.push(other.or(Failure(error)));

				return results;
			},
			<I, T, E>({ effect, rescue, ready }: Parts<I, T, E>) => {
				const kept = effect.orElse((held) => Failure(held));

				// @ts-expect-error: null isn't T
				return (ready ? kept.orElse(rescue) : kept).orElse(() => Success(null));
			},
			<I, T, E, F>({ effect }: Parts<I, T, E>, next: () => Effect<I, T, F>) => {
				return [next].reduce(
					// @ts-expect-error: F isn't E
					(chained, step) => chained.andThen(step),
					effect.andThen((held) => Success(held)),
				);
			},
		];

		// Then: none compiles
		assertEquals(calls.length, 5, "each mismatch should only be written");
	});
});

Deno.test("explicit type arguments keep their positions", () => {
	// Given: effects that read the config, and a Success, which reads nothing

	// When: naming the next value, then the receiver's input and error
	const next = readUrl.andThen<number>((url) => Success(url.length));
	const widened = readUrl.andThen<never, Config, NotFound | Denied>(() => {
		return Failure(new Denied());
	});
	const reading = Success(1).andThen<string, Config, NotFound>(() => readUrl);
	const both = readUrl.andThen<string, Config & Database>(() => readName);
	const refused = readUrl.orElse<Denied>(() => Failure(new Denied()));

	// Then: each is what was named
	assertType<IsExact<typeof next, Effect<Config, number, NotFound>>>(true);
	assertType<IsExact<typeof widened, Effect<Config, never, NotFound | Denied>>>(
		true,
	);
	assertType<IsExact<typeof reading, Effect<Config, string, NotFound>>>(true);
	assertType<IsExact<typeof both, NeedsBoth>>(true);
	assertType<IsExact<typeof refused, Effect<Config, string, Denied>>>(true);
});

/**
 * What main `Result`'s `and`, `andThen`, `or` and `orElse` accept, and the
 * exact type they return: the receiver's error (or value) is kept, and the
 * next step supplies it only where the receiver's is `never`. So a call never
 * makes a union.
 */

import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Decided } from "../../decided/mod.ts";
import type * as mini from "../mini/mod.ts";
import { Err, Ok, type Result } from "./mod.ts";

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

/** A lookup's result, as a helper with no annotation returns it. */
const lookUp = (found: boolean) => (found ? Ok(1) : Err(new NotFound()));

/**
 * Whether two types are one, as `IsExact` asks of types that no type parameter
 * is in: it maps over a type's members, which it can't do to a generic one's.
 */
type Same<A, B> =
	(<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2
		? true
		: false;

/** What the generic helpers below build their chains from. */
interface Parts<T, E> {
	/** The receiver */
	readonly result: Result<T, E>;
	/** A value, whose `Ok` leaves the error open */
	readonly value: T;
	/** An error, whose `Err` leaves the value open */
	readonly error: E;
	/** A step declared to have both types */
	readonly other: Result<T, E>;
	/** One that takes the value */
	readonly next: (value: T) => Result<T, E>;
	/** One that takes the error */
	readonly rescue: (error: E) => Result<T, E>;
	/** Which arm a ternary takes */
	readonly ready: boolean;
}

/** `any`, as untyped code hands it over. */
type Any = ReturnType<typeof JSON.parse>;

Deno.test("a step supplies the type of a receiver that has none", () => {
	// Given: steps that can and can't fail
	const fails = () => Err(new NotFound());

	// When: an Ok is followed, and an Err recovered
	const followed = Ok(1).andThen(fails);
	const followedBy = Ok(1).and(fails());
	const recovered = Err("x").orElse(() => Ok(1));
	const recoveredBy = Err("x").or(Ok(1));

	// Then: the step decides the type the receiver leaves open
	assertType<IsExact<typeof followed, Result<never, NotFound>>>(true);
	assertType<IsExact<typeof followedBy, Result<never, NotFound>>>(true);
	assertType<IsExact<typeof recovered, Result<number, never>>>(true);
	assertType<IsExact<typeof recoveredBy, Result<number, never>>>(true);

	assertEquals(
		recovered.unwrap(),
		1,
		"a recovered Err should hold the step's value",
	);

	// When: the step is the one that leaves it open
	const kept = Err<number, NotFound>(new NotFound()).andThen(() => Ok(1));
	const keptValue = Ok(1).or(Err("x"));

	// Then: the receiver decides
	assertType<IsExact<typeof kept, Result<number, NotFound>>>(true);
	assertType<IsExact<typeof keptValue, Result<number, string>>>(true);

	// When: the step itself has arms
	const checked = Ok(1).andThen((n) => (n > 0 ? Ok("a") : Err(new Denied())));

	// Then: they are the step's one type
	assertType<IsExact<typeof checked, Result<string, Denied>>>(true);
});

Deno.test("a receiver's type is kept, whatever the step could have inferred", () => {
	// Given: receivers whose types say more than a step's literal does
	const counts: Result<Map<string, number>, NotFound> = Ok(new Map());
	const failures: Result<number, Map<string, number>> = Ok(1);
	const named: Result<{ id: number; name?: string }, NotFound> = Ok({ id: 1 });
	const mode: Result<"on" | "off", NotFound> = Ok("on");
	const shape: Result<Shape, NotFound> = Err(new NotFound());
	const shapeless: Result<number, Shape> = Ok(1);
	const pair: Result<[number, string], NotFound> = Err(new NotFound());
	const record: Result<Record<string, number>, NotFound> = Ok({});

	// When: each is given a step
	const emptied = counts.or(Ok(new Map()));
	const emptiedLater = counts.orElse(() => Ok(new Map()));
	const failed = failures.and(Err(new Map()));
	const failedLater = failures.andThen(() => Err(new Map()));
	const anonymous = named.or(Ok({ id: 1 }));
	const off = mode.orElse((error) => (error.id ? Ok("off") : Err(error)));
	const circle = shape.or(Ok({ kind: "circle", radius: 1 }));
	const circleLater = shape.orElse(() => Ok({ kind: "circle", radius: 1 }));
	const square = shapeless.andThen((side) => Err({ kind: "square", side }));
	const tuple = pair.orElse(() => Ok([1, "a"]));
	const counted = record.or(Ok({ a: 1 }));

	// Then: each result has exactly the receiver's type
	assertType<IsExact<typeof emptied, Result<Map<string, number>, never>>>(true);
	assertType<IsExact<typeof emptiedLater, Result<Map<string, number>, never>>>(
		true,
	);
	assertType<IsExact<typeof failed, Result<never, Map<string, number>>>>(true);
	assertType<IsExact<typeof failedLater, Result<never, Map<string, number>>>>(
		true,
	);
	assertType<
		IsExact<typeof anonymous, Result<{ id: number; name?: string }, never>>
	>(true);
	assertType<IsExact<typeof off, Result<"on" | "off", NotFound>>>(true);
	assertType<IsExact<typeof circle, Result<Shape, never>>>(true);
	assertType<IsExact<typeof circleLater, Result<Shape, never>>>(true);
	assertType<IsExact<typeof square, Result<never, Shape>>>(true);
	assertType<IsExact<typeof tuple, Result<[number, string], never>>>(true);
	assertType<IsExact<typeof counted, Result<Record<string, number>, never>>>(
		true,
	);

	// Then: a negative control, since IsExact tells any apart
	assertType<IsExact<typeof emptied, Result<Map<Any, Any>, never>>>(false);
});

Deno.test("a step of another type is rejected, never joined", () => {
	// Given: receivers of one error and one value each
	const found = Ok<number, NotFound>(1);
	const missing = Ok<number, "missing">(1);
	const mode: Result<"on" | "off", NotFound> = Ok("on");
	const shape: Result<Shape, NotFound> = Err(new NotFound());
	const timeout = Err<number, Timeout>(new Timeout());

	// When: writing a step that doesn't fit each
	const calls = [
		// @ts-expect-error: a Denied isn't a NotFound
		(): unknown => found.and(Err(new Denied())),
		// @ts-expect-error: nor is one from a callback
		(): unknown => found.andThen(() => Err(new Denied())),
		// @ts-expect-error: nor is one arm of a callback's
		(): unknown => found.andThen((n) => (n > 0 ? Ok(n) : Err(new Denied()))),
		// @ts-expect-error: "denied" isn't "missing"
		(): unknown => missing.and(Ok<number, "denied">(1)),
		// @ts-expect-error: nor is one from a callback
		(): unknown => missing.andThen(() => Err("denied")),
		// @ts-expect-error: a string isn't a number
		(): unknown => found.or(Ok("a")),
		// @ts-expect-error: null isn't a number
		(): unknown => found.or(Ok(null)),
		// @ts-expect-error: undefined isn't a number
		(): unknown => found.orElse(() => Ok(undefined)),
		// @ts-expect-error: a misspelled mode
		(): unknown => mode.orElse(() => Ok("oof")),
		// @ts-expect-error: a misspelled variant
		(): unknown => shape.or(Ok({ kind: "circel", radius: 1 })),
		// @ts-expect-error: a misspelled variant from a callback
		(): unknown => shape.orElse(() => Ok({ kind: "circel", radius: 1 })),
		// @ts-expect-error: a Missing has no ms, though a Timeout fits a Missing
		(): unknown => timeout.and(Err<number, Missing>(new Missing())),
		// @ts-expect-error: an unknown may not be a number
		(): unknown => found.or(Ok<unknown>(1)),
		// @ts-expect-error: an annotation on the result doesn't widen the receiver
		(): Result<number | null, NotFound> => found.or(Ok(null)),
		// @ts-expect-error: nor does one on its error
		(): Result<1, NotFound | Denied> => found.andThen(() => Err(new Denied())),
	];

	// Then: none compiles
	assertEquals(calls.length, 15, "each mismatch should only be written");

	// Then: a step that fits a wider receiver is accepted, and the receiver's
	// type kept
	const wider = Err<number, Missing>(new Missing()).andThen(() =>
		Err<number, Timeout>(new Timeout()),
	);
	assertType<IsExact<typeof wider, Result<number, Missing>>>(true);

	const either = Ok<1, NotFound | Denied>(1).and(Err(new Denied()));
	assertType<IsExact<typeof either, Result<never, NotFound | Denied>>>(true);
});

Deno.test("a step's declared union is kept whole where the receiver has no type", async (t) => {
	// Given: a lookup that is found
	const known: Result<number, NotFound> = Ok(1);

	await t.step("two unrelated classes", () => {
		// Given: a step declared to fail with either, and one to hold either
		const fails = Ok<string, NotFound | Denied>("a");
		const holds = Err<NotFound | Denied, Denied>(new Denied());

		// When: the first follows an Ok, by value, by callback and by name
		const withAnd = Ok(1).and(fails);
		const withAndThen = Ok(1).andThen(() => fails);
		const byName = Ok(1).andThen(
			(_: number): Result<string, NotFound | Denied> => fails,
		);
		const branching = Ok(1).andThen((n) => (n > 0 ? fails : Ok("b")));
		const narrowed = known.isOk() ? known.and(fails) : fails;

		// Then: the chain fails with either
		assertType<IsExact<typeof withAnd, Result<string, NotFound | Denied>>>(
			true,
		);
		assertType<IsExact<typeof withAndThen, Result<string, NotFound | Denied>>>(
			true,
		);
		assertType<IsExact<typeof byName, Result<string, NotFound | Denied>>>(true);
		assertType<IsExact<typeof branching, Result<string, NotFound | Denied>>>(
			true,
		);
		assertType<IsExact<typeof narrowed, Result<string, NotFound | Denied>>>(
			true,
		);

		// When: the second recovers an Err
		const withOr = Err(1).or(holds);
		const withOrElse = Err(1).orElse(() => holds);
		const orByName = Err(1).orElse(
			(_: number): Result<NotFound | Denied, Denied> => holds,
		);

		// Then: the chain holds either
		assertType<IsExact<typeof withOr, Result<NotFound | Denied, Denied>>>(true);
		assertType<IsExact<typeof withOrElse, Result<NotFound | Denied, Denied>>>(
			true,
		);
		assertType<IsExact<typeof orByName, Result<NotFound | Denied, Denied>>>(
			true,
		);

		// When: steps of each follow
		const again = withAnd.and(fails).andThen(() => fails);
		const orAgain = withOr.or(holds).orElse(() => holds);

		// Then: they fit
		assertType<IsExact<typeof again, Result<string, NotFound | Denied>>>(true);
		assertType<IsExact<typeof orAgain, Result<NotFound | Denied, Denied>>>(
			true,
		);

		assertEquals(again.unwrap(), "a", "the last step's value should be held");
	});

	await t.step("two where Timeout fits Missing", () => {
		// Given: a step declared to fail with either, and one to hold either
		const fails = Ok<string, Missing | Timeout>("a");
		const holds = Err<Missing | Timeout, Denied>(new Denied());

		// When: the first follows an Ok, by value, by callback and by name
		const withAnd = Ok(1).and(fails);
		const withAndThen = Ok(1).andThen(() => fails);
		const byName = Ok(1).andThen(
			(_: number): Result<string, Missing | Timeout> => fails,
		);
		const branching = Ok(1).andThen((n) => (n > 0 ? fails : Ok("b")));
		const narrowed = known.isOk() ? known.and(fails) : fails;

		// Then: the chain fails with either
		assertType<IsExact<typeof withAnd, Result<string, Missing | Timeout>>>(
			true,
		);
		assertType<IsExact<typeof withAndThen, Result<string, Missing | Timeout>>>(
			true,
		);
		assertType<IsExact<typeof byName, Result<string, Missing | Timeout>>>(true);
		assertType<IsExact<typeof branching, Result<string, Missing | Timeout>>>(
			true,
		);
		assertType<IsExact<typeof narrowed, Result<string, Missing | Timeout>>>(
			true,
		);

		// When: the second recovers an Err
		const withOr = Err(1).or(holds);
		const withOrElse = Err(1).orElse(() => holds);
		const orByName = Err(1).orElse(
			(_: number): Result<Missing | Timeout, Denied> => holds,
		);

		// Then: the chain holds either
		assertType<IsExact<typeof withOr, Result<Missing | Timeout, Denied>>>(true);
		assertType<IsExact<typeof withOrElse, Result<Missing | Timeout, Denied>>>(
			true,
		);
		assertType<IsExact<typeof orByName, Result<Missing | Timeout, Denied>>>(
			true,
		);

		// When: steps of each follow
		const again = withAnd.and(fails).andThen(() => fails);
		const orAgain = withOr.or(holds).orElse(() => holds);

		// Then: they fit
		assertType<IsExact<typeof again, Result<string, Missing | Timeout>>>(true);
		assertType<IsExact<typeof orAgain, Result<Missing | Timeout, Denied>>>(
			true,
		);

		assertEquals(again.unwrap(), "a", "the last step's value should be held");
	});

	await t.step("two tagged objects", () => {
		// Given: a step declared to fail with either, and one to hold either
		const fails = Ok<string, Shape>("a");
		const holds = Err<Shape, Denied>(new Denied());

		// When: the first follows an Ok, by value, by callback and by name
		const withAnd = Ok(1).and(fails);
		const withAndThen = Ok(1).andThen(() => fails);
		const byName = Ok(1).andThen((_: number): Result<string, Shape> => fails);
		const branching = Ok(1).andThen((n) => (n > 0 ? fails : Ok("b")));
		const narrowed = known.isOk() ? known.and(fails) : fails;

		// Then: the chain fails with either
		assertType<IsExact<typeof withAnd, Result<string, Shape>>>(true);
		assertType<IsExact<typeof withAndThen, Result<string, Shape>>>(true);
		assertType<IsExact<typeof byName, Result<string, Shape>>>(true);
		assertType<IsExact<typeof branching, Result<string, Shape>>>(true);
		assertType<IsExact<typeof narrowed, Result<string, Shape>>>(true);

		// When: the second recovers an Err
		const withOr = Err(1).or(holds);
		const withOrElse = Err(1).orElse(() => holds);
		const orByName = Err(1).orElse((_: number): Result<Shape, Denied> => holds);

		// Then: the chain holds either
		assertType<IsExact<typeof withOr, Result<Shape, Denied>>>(true);
		assertType<IsExact<typeof withOrElse, Result<Shape, Denied>>>(true);
		assertType<IsExact<typeof orByName, Result<Shape, Denied>>>(true);

		// When: steps of each follow
		const again = withAnd.and(fails).andThen(() => fails);
		const orAgain = withOr.or(holds).orElse(() => holds);

		// Then: they fit
		assertType<IsExact<typeof again, Result<string, Shape>>>(true);
		assertType<IsExact<typeof orAgain, Result<Shape, Denied>>>(true);

		assertEquals(again.unwrap(), "a", "the last step's value should be held");
	});

	await t.step("primitives of several kinds", () => {
		// Given: a step declared to fail with either, and one to hold either
		const fails = Ok<string, string | number | null>("a");
		const holds = Err<string | number | null, Denied>(new Denied());

		// When: the first follows an Ok, by value, by callback and by name
		const withAnd = Ok(1).and(fails);
		const withAndThen = Ok(1).andThen(() => fails);
		const byName = Ok(1).andThen(
			(_: number): Result<string, string | number | null> => fails,
		);
		const branching = Ok(1).andThen((n) => (n > 0 ? fails : Ok("b")));
		const narrowed = known.isOk() ? known.and(fails) : fails;

		// Then: the chain fails with either
		assertType<IsExact<typeof withAnd, Result<string, string | number | null>>>(
			true,
		);
		assertType<
			IsExact<typeof withAndThen, Result<string, string | number | null>>
		>(true);
		assertType<IsExact<typeof byName, Result<string, string | number | null>>>(
			true,
		);
		assertType<
			IsExact<typeof branching, Result<string, string | number | null>>
		>(true);
		assertType<
			IsExact<typeof narrowed, Result<string, string | number | null>>
		>(true);

		// When: the second recovers an Err
		const withOr = Err(1).or(holds);
		const withOrElse = Err(1).orElse(() => holds);
		const orByName = Err(1).orElse(
			(_: number): Result<string | number | null, Denied> => holds,
		);

		// Then: the chain holds either
		assertType<IsExact<typeof withOr, Result<string | number | null, Denied>>>(
			true,
		);
		assertType<
			IsExact<typeof withOrElse, Result<string | number | null, Denied>>
		>(true);
		assertType<
			IsExact<typeof orByName, Result<string | number | null, Denied>>
		>(true);

		// When: steps of each follow
		const again = withAnd.and(fails).andThen(() => fails);
		const orAgain = withOr.or(holds).orElse(() => holds);

		// Then: they fit
		assertType<IsExact<typeof again, Result<string, string | number | null>>>(
			true,
		);
		assertType<IsExact<typeof orAgain, Result<string | number | null, Denied>>>(
			true,
		);

		assertEquals(again.unwrap(), "a", "the last step's value should be held");
	});

	await t.step("tuples", () => {
		// Given: a step declared to fail with either, and one to hold either
		const fails = Ok<string, [number] | [string, string]>("a");
		const holds = Err<[number] | [string, string], Denied>(new Denied());

		// When: the first follows an Ok, by value, by callback and by name
		const withAnd = Ok(1).and(fails);
		const withAndThen = Ok(1).andThen(() => fails);
		const byName = Ok(1).andThen(
			(_: number): Result<string, [number] | [string, string]> => fails,
		);
		const branching = Ok(1).andThen((n) => (n > 0 ? fails : Ok("b")));
		const narrowed = known.isOk() ? known.and(fails) : fails;

		// Then: the chain fails with either
		assertType<
			IsExact<typeof withAnd, Result<string, [number] | [string, string]>>
		>(true);
		assertType<
			IsExact<typeof withAndThen, Result<string, [number] | [string, string]>>
		>(true);
		assertType<
			IsExact<typeof byName, Result<string, [number] | [string, string]>>
		>(true);
		assertType<
			IsExact<typeof branching, Result<string, [number] | [string, string]>>
		>(true);
		assertType<
			IsExact<typeof narrowed, Result<string, [number] | [string, string]>>
		>(true);

		// When: the second recovers an Err
		const withOr = Err(1).or(holds);
		const withOrElse = Err(1).orElse(() => holds);
		const orByName = Err(1).orElse(
			(_: number): Result<[number] | [string, string], Denied> => holds,
		);

		// Then: the chain holds either
		assertType<
			IsExact<typeof withOr, Result<[number] | [string, string], Denied>>
		>(true);
		assertType<
			IsExact<typeof withOrElse, Result<[number] | [string, string], Denied>>
		>(true);
		assertType<
			IsExact<typeof orByName, Result<[number] | [string, string], Denied>>
		>(true);

		// When: steps of each follow
		const again = withAnd.and(fails).andThen(() => fails);
		const orAgain = withOr.or(holds).orElse(() => holds);

		// Then: they fit
		assertType<
			IsExact<typeof again, Result<string, [number] | [string, string]>>
		>(true);
		assertType<
			IsExact<typeof orAgain, Result<[number] | [string, string], Denied>>
		>(true);

		assertEquals(again.unwrap(), "a", "the last step's value should be held");
	});
});

Deno.test("a step whose own type nothing fixes takes the receiver's", () => {
	// Given: steps generic in the error, and in the value
	const parse = <T, E>(value: T): Result<T, E> => Ok<T, E>(value);
	const refuse = <T, E>(error: E): Result<T, E> => Err<T, E>(error);

	// When: they follow an Ok, or recover an Err
	const parsed = Ok(1).andThen((n) => parse(n));
	const parsedBy = Ok(1).and(parse("a"));
	const branching = Ok(1).andThen((n) => {
		return n > 0 ? parse(n) : Err(new NotFound());
	});
	const refused = Err("x").orElse((error) => refuse(error));
	const refusedBy = Err("x").or(refuse("y"));

	// Then: they can't fail, or hold a value, unless an arm says so
	assertType<IsExact<typeof parsed, Result<number, never>>>(true);
	assertType<IsExact<typeof parsedBy, Result<string, never>>>(true);
	assertType<IsExact<typeof branching, Result<number, NotFound>>>(true);
	assertType<IsExact<typeof refused, Result<never, string>>>(true);
	assertType<IsExact<typeof refusedBy, Result<never, string>>>(true);

	// When: steps that can fail follow
	const missing = parsed.andThen(() => Err(new NotFound()));
	// @ts-expect-error: the chain fails with NotFound
	const mismatched = (): unknown => missing.andThen(() => Err(new Denied()));

	// Then: the first decides the error, and the second must fit it
	assertType<IsExact<typeof missing, Result<never, NotFound>>>(true);

	assertEquals(typeof mismatched, "function", "it should only be written");

	// Then: a receiver that has an error, or arms, or is narrowed, keeps it
	const found: Result<number, NotFound> = Ok(1);
	const kept = found.andThen((n) => parse(n));
	const keptByName = found.andThen(parse);
	const keptArms = lookUp(true).andThen((n) => parse(n));
	assertType<IsExact<typeof kept, Result<number, NotFound>>>(true);
	assertType<IsExact<typeof keptByName, Result<number, NotFound>>>(true);
	assertType<IsExact<typeof keptArms, Result<number, NotFound>>>(true);
	if (found.isOk()) {
		const narrowed = found.andThen((n) => parse(n));
		assertType<IsExact<typeof narrowed, Result<number, never>>>(true);
	}
});

Deno.test("a conditional's two arms infer exactly in all four methods", () => {
	// Given: a Result from a helper with no annotation
	const arms = lookUp(true);

	// When: calling each method on it
	const withAnd = arms.and(Ok("a"));
	const withAndThen = arms.andThen((n) => Ok(n * 2));
	const same = arms.andThen((n) => Ok(n));
	const failing = arms.andThen(() => Err(new NotFound()));
	const withArms = arms.andThen(() => lookUp(false));
	const withOr = arms.or(Ok(0));
	const withOrElse = arms.orElse((error) => Ok(error.id.length));
	const refused = arms.orElse((error) => Err(error));

	// Then: each takes the Ok arm's value and the Err arm's error
	assertType<IsExact<typeof withAnd, Result<string, NotFound>>>(true);
	assertType<IsExact<typeof withAndThen, Result<number, NotFound>>>(true);
	assertType<IsExact<typeof same, Result<number, NotFound>>>(true);
	assertType<IsExact<typeof failing, Result<never, NotFound>>>(true);
	assertType<IsExact<typeof withArms, Result<number, NotFound>>>(true);
	assertType<IsExact<typeof withOr, Result<number, never>>>(true);
	assertType<IsExact<typeof withOrElse, Result<number, never>>>(true);
	assertType<IsExact<typeof refused, Result<number, NotFound>>>(true);

	// When: writing a step of another type
	const calls = [
		// @ts-expect-error: the Err arm holds a NotFound
		(): unknown => arms.and(Err(new Denied())),
		// @ts-expect-error: nor does a callback change it
		(): unknown => arms.andThen(() => Err(new Denied())),
		// @ts-expect-error: the Ok arm holds a number
		(): unknown => arms.or(Ok("a")),
		// @ts-expect-error: nor does a callback change it
		(): unknown => arms.orElse(() => Ok("a")),
	];

	// Then: none compiles
	assertEquals(calls.length, 4, "each mismatch should only be written");
});

Deno.test("a receiver that a predicate narrowed leaves open what it can't hold", () => {
	// Given: a lookup that can miss
	const found: Result<number, NotFound> = Ok<number, NotFound>(1);

	// When: it is known to be Ok
	if (found.isOk()) {
		const denied = found.andThen(() => Err(new Denied()));
		const deniedBy = found.and(Err(new Denied()));
		const kept = found.or(Ok(2));
		// @ts-expect-error: it still holds a number
		const replaced = (): unknown => found.or(Ok("a"));

		// Then: it has no error, and keeps its value's type
		assertType<IsExact<typeof denied, Result<never, Denied>>>(true);
		assertType<IsExact<typeof deniedBy, Result<never, Denied>>>(true);
		assertType<IsExact<typeof kept, Result<number, never>>>(true);

		assertEquals(typeof replaced, "function", "it should only be written");
	}
	if (found.isOkAnd((n): n is 1 => n === 1)) {
		const denied = found.andThen(() => Err(new Denied()));
		assertType<IsExact<typeof denied, Result<never, Denied>>>(true);
	}

	// When: it is known not to be Ok, or to be an Err
	if (!found.isOk()) {
		const kept = found.andThen((n: number) => Ok(n));
		assertType<IsExact<typeof kept, Result<number, NotFound>>>(true);
	}
	const missed: Result<number, NotFound> = Err<number, NotFound>(
		new NotFound(),
	);
	if (missed.isErr()) {
		const named = missed.orElse((error) => Ok(error.id));
		const namedBy = missed.or(Ok("a"));
		const kept = missed.andThen(() => Err(new NotFound()));
		// @ts-expect-error: it still holds a NotFound
		const replaced = (): unknown => missed.and(Err(new Denied()));

		// Then: it has no value, and keeps its error's type
		assertType<IsExact<typeof named, Result<string, never>>>(true);
		assertType<IsExact<typeof namedBy, Result<string, never>>>(true);
		assertType<IsExact<typeof kept, Result<never, NotFound>>>(true);

		assertEquals(typeof replaced, "function", "it should only be written");
	}
	if (missed.isErrAnd((error): error is NotFound => error.id === "a")) {
		const named = missed.orElse((error) => Ok(error.id));
		assertType<IsExact<typeof named, Result<string, never>>>(true);
	}
});

Deno.test("an any argument doesn't change the receiver's type", () => {
	// Given: a receiver with types, one with no value type, and a Result<any, any>
	const found = Ok<number, NotFound>(1);
	const anything: Result<Any, Any> = Ok("a");

	// When: combining them
	const kept = found.or(anything);
	const keptError = found.and(anything);
	const open = Err("x").or(Ok<Any>(1));
	const fromAny = anything.or(Ok(1));

	// Then: the any is taken only where the receiver has no type
	assertType<IsExact<typeof kept, Result<number, Any>>>(true);
	assertType<IsExact<typeof keptError, Result<Any, NotFound>>>(true);
	assertType<IsExact<typeof open, Result<Any, never>>>(true);
	assertType<IsExact<typeof fromAny, Result<Any, never>>>(true);
});

Deno.test("code generic over a Result's types chains, and returns without an annotation", () => {
	// Given: helpers generic over the value and the error
	const twice = <T, E>(
		result: Result<T, E>,
		next: (value: T) => Result<T, E>,
	): Result<T, E> => result.andThen(next).andThen(next);
	const inferred = <T, E>(
		result: Result<T, E>,
		next: (value: T) => mini.Result<T, E>,
	) => result.andThen(next).andThen(next);
	const mixed = <T, E>(result: Result<T, E>, value: T): Result<T, E> => {
		const chained = result.andThen((held) => Ok(held));
		const failed = chained.orElse((error) => Err(error));

		return failed.and(result).or(Ok(value));
	};
	const opened = <T, E>(
		result: Result<T, never>,
		next: (value: T) => Result<T, E>,
	): Result<T, E> => result.andThen(next);

	// When: calling them, and naming the inferred one's result
	const annotated = <T, E>(
		result: Result<T, E>,
		next: (value: T) => Result<T, E>,
	): Result<T, E> => inferred(result, next);
	const increment = (n: number): Result<number, NotFound> => Ok(n + 1);
	const results = [
		twice(Ok<number, NotFound>(1), increment),
		annotated(Ok<number, NotFound>(1), increment),
		mixed(Ok<number, NotFound>(1), 2),
		opened(Ok(1), increment),
	];

	// Then: each is a Result of them
	assertType<IsExact<typeof results, Result<number, NotFound>[]>>(true);

	assertEquals(
		results.map((result) => result.unwrap()),
		[3, 3, 1, 2],
		"each should run its steps",
	);

	// When: a step fails with another type parameter, or with a class
	const calls = [
		// @ts-expect-error: F isn't E
		<T, E, F>(r: Result<T, E>, s: Result<T, F>): Result<T, E | F> => r.and(s),
		// @ts-expect-error: a NotFound isn't E
		<T, E>(r: Result<T, E>): unknown => r.andThen(() => Err(new NotFound())),
	];

	// Then: neither compiles
	assertEquals(calls.length, 2, "each mismatch should only be written");
});

Deno.test("a step that can't fail, or can't succeed, leaves generic code its types", () => {
	// Given: helpers generic over the value and the error, whose first step
	// is declared to have no error, or no value, and whose second has both
	/** What the second steps hold. */
	const NEXT = 2;

	const andThenTwice = <T, E>(
		result: Result<T, E>,
		keep: (value: T) => Result<T, never>,
		next: (value: T) => Result<T, E>,
	): Result<T, E> => result.andThen(keep).andThen(next);
	const andTwice = <T, E>(
		result: Result<T, E>,
		kept: Result<T, never>,
		next: Result<T, E>,
	): Result<T, E> => result.and(kept).and(next);
	const orElseTwice = <T, E>(
		result: Result<T, E>,
		refuse: (error: E) => Result<never, E>,
		next: (error: E) => Result<T, E>,
	): Result<T, E> => result.orElse(refuse).orElse(next);
	const orTwice = <T, E>(
		result: Result<T, E>,
		refused: Result<never, E>,
		next: Result<T, E>,
	): Result<T, E> => result.or(refused).or(next);

	// Given: one whose receiver's error is a union, and one that has none
	const failsLater = <T, E>(
		result: Result<T, E | NotFound>,
		next: (value: T) => Result<T, E>,
	): Result<T, E | NotFound> => {
		return result.andThen(next).andThen(() => Err(new NotFound()));
	};
	const opened = <T, E>(
		result: Result<T, never>,
		next: (value: T) => Result<T, E>,
	): Result<T, E> => result.andThen(next).andThen(next);

	// When: calling them
	const found = Ok<number, NotFound>(1);
	const missing = Err<number, NotFound>(new NotFound());
	const fallback = Ok<number, NotFound>(NEXT);
	const next = (): Result<number, NotFound> => fallback;
	const results = [
		andThenTwice(found, (n) => Ok(n), next),
		andTwice(found, Ok(1), fallback),
		orElseTwice(missing, (error) => Err(error), next),
		orTwice(missing, Err(new NotFound()), fallback),
		opened(Ok(1), next),
	];
	const failed = failsLater(found, next);

	// Then: each is a Result of what its code is generic over
	assertType<IsExact<typeof results, Result<number, NotFound>[]>>(true);

	assertEquals(
		results.map((result) => result.unwrap()),
		[NEXT, NEXT, NEXT, NEXT, NEXT],
		"each should run both steps",
	);

	assert(failed.isErr(), "the last step should fail");

	// When: the second step has another type
	const calls = [
		<T, E>(r: Result<T, E>, s: Result<T, never>): unknown => {
			// @ts-expect-error: a NotFound isn't E
			return r.and(s).andThen(() => Err(new NotFound()));
		},
		<T, E, F>(
			r: Result<T, E>,
			s: Result<T, never>,
			next: Result<T, F>,
		): unknown => {
			// @ts-expect-error: F isn't E
			return r.and(s).and(next);
		},
		<T, U, E>(
			r: Result<T, E>,
			s: Result<never, E>,
			next: Result<U, E>,
		): unknown => {
			// @ts-expect-error: U isn't T
			return r.or(s).or(next);
		},
	];

	// Then: none compiles
	assertEquals(calls.length, 3, "each mismatch should only be written");
});

Deno.test("a generic chain's type doesn't nest as its open steps add up", () => {
	// Given: chains generic over the value and the error, whose every step
	// leaves the type it shares with the receiver open
	const chains = <T, E>({ result, value, error }: Parts<T, E>) => {
		const ands = result.and(Ok(value)).and(Ok(value)).and(Ok(value));
		const andThens = result
			.andThen((held) => Ok(held))
			.andThen((held) => Ok(held))
			.andThen((held) => Ok(held));
		// {}
		const ors = result.or(Err(error)).or(Err(error)).or(Err(error));
		const orElses = result
			.orElse((held) => Err(held))
			.orElse((held) => Err(held))
			.orElse((held) => Err(held));
		// {}
		const alternating = result
			.andThen((held) => Ok(held))
			.orElse((held) => Err(held))
			.andThen((held) => Ok(held))
			.orElse((held) => Err(held));
		// {}

		// Then: each type is as one step would leave it
		type KeepsError = Result<T, Decided<E, E>>;
		type KeepsValue = Result<Decided<T, T>, E>;
		type KeepsBoth = Result<Decided<T, T>, Decided<E, E>>;
		assertType<Same<typeof ands, KeepsError>>(true);
		assertType<Same<typeof andThens, KeepsError>>(true);
		assertType<Same<typeof ors, KeepsValue>>(true);
		assertType<Same<typeof orElses, KeepsValue>>(true);
		assertType<Same<typeof alternating, KeepsBoth>>(true);

		// Then: negative controls, since Same tells a nested type apart
		type Doubled = Result<T, Decided<Decided<E, E>, Decided<E, E>>>;
		type Nested = Result<T, Decided<Decided<E, never>, never>>;
		// @ts-expect-error: a step doesn't name the last one's type twice
		assertType<Same<typeof andThens, Doubled>>(true);
		// @ts-expect-error: nor wrap it once more
		assertType<Same<typeof andThens, Nested>>(true);

		return [ands, andThens, ors, orElses, alternating];
	};

	// When: running them on a Result with types
	const results = chains<number, NotFound>({
		result: Ok<number, NotFound>(1),
		value: 1,
		error: new NotFound(),
		other: Ok<number, NotFound>(1),
		next: () => Ok<number, NotFound>(1),
		rescue: () => Ok<number, NotFound>(1),
		ready: true,
	});

	// Then: each is a Result of them
	assertType<IsExact<typeof results, Result<number, NotFound>[]>>(true);

	assertEquals(
		results.map((result) => result.unwrap()),
		[1, 1, 1, 1, 1],
		"each should keep the value",
	);
});

Deno.test("in generic code, an open step's result goes where a declared step's does", async (t) => {
	// Given: a Result that is Ok and one that isn't, with the parts of each
	// chain
	/** What each declared step holds. */
	const LAST = 2;

	const steps = {
		value: 1,
		error: new NotFound(),
		other: Ok<number, NotFound>(LAST),
		next: () => Ok<number, NotFound>(LAST),
		rescue: () => Ok<number, NotFound>(LAST),
		ready: true,
	};
	const found: Parts<number, NotFound> = {
		...steps,
		result: Ok<number, NotFound>(1),
	};
	const missing: Parts<number, NotFound> = {
		...steps,
		result: Err<number, NotFound>(new NotFound()),
	};

	await t.step("a variable takes one after the other", () => {
		// Given: helpers that reassign a variable, one per method
		const ands = <T, E>({ result, value, other }: Parts<T, E>) => {
			let chained = result.and(Ok(value));
			chained = result.and(other);

			return chained;
		};
		const andThens = <T, E>({ result, next }: Parts<T, E>) => {
			let chained = result.andThen((held) => Ok(held));
			chained = result.andThen(next);

			return chained;
		};
		const ors = <T, E>({ result, error, other }: Parts<T, E>) => {
			let chained = result.or(Err(error));
			chained = result.or(other);

			return chained;
		};
		const orElses = <T, E>({ result, rescue }: Parts<T, E>) => {
			let chained = result.orElse((held) => Err(held));
			chained = result.orElse(rescue);

			return chained;
		};

		// When: calling them
		const results = [
			ands(found),
			andThens(found),
			ors(missing),
			orElses(missing),
		];

		// Then: each ends with the declared step's result
		assertType<IsExact<typeof results, Result<number, NotFound>[]>>(true);

		assertEquals(
			results.map((result) => result.unwrap()),
			[LAST, LAST, LAST, LAST],
			"each should run its last step",
		);
	});

	await t.step("a loop's variable takes a declared step on itself", () => {
		// Given: helpers that chain each of a list's steps, one per method
		const ands = <T, E>({ result, value, other }: Parts<T, E>) => {
			let chained = result.and(Ok(value));
			for (const step of [other, other]) {
				chained = chained.and(step);
			}

			return chained;
		};
		const andThens = <T, E>({ result, next }: Parts<T, E>) => {
			let chained = result.andThen((held) => Ok(held));
			for (const step of [next, next]) {
				chained = chained.andThen(step);
			}

			return chained;
		};
		const ors = <T, E>({ result, error, other }: Parts<T, E>) => {
			let chained = result.or(Err(error));
			for (const step of [other, other]) {
				chained = chained.or(step);
			}

			return chained;
		};
		const orElses = <T, E>({ result, rescue }: Parts<T, E>) => {
			let chained = result.orElse((held) => Err(held));
			for (const step of [rescue, rescue]) {
				chained = chained.orElse(step);
			}

			return chained;
		};

		// When: calling them
		const results = [
			ands(found),
			andThens(found),
			ors(missing),
			orElses(missing),
		];

		// Then: each ends with the last step's result
		assertType<IsExact<typeof results, Result<number, NotFound>[]>>(true);

		assertEquals(
			results.map((result) => result.unwrap()),
			[LAST, LAST, LAST, LAST],
			"each should run its last step",
		);
	});

	await t.step("an array takes both", () => {
		// Given: helpers that collect both, one per method
		const ands = <T, E>({ result, value, other }: Parts<T, E>) => {
			const results = [result.and(Ok(value))];
			results.push(result.and(other));

			return results;
		};
		const andThens = <T, E>({ result, next }: Parts<T, E>) => {
			const results = [result.andThen((held) => Ok(held))];
			results.push(result.andThen(next));

			return results;
		};
		const ors = <T, E>({ result, error, other }: Parts<T, E>) => {
			const results = [result.or(Err(error))];
			results.push(result.or(other));

			return results;
		};
		const orElses = <T, E>({ result, rescue }: Parts<T, E>) => {
			const results = [result.orElse((held) => Err(held))];
			results.push(result.orElse(rescue));

			return results;
		};

		// When: calling them
		const results = [
			ands(found),
			andThens(found),
			ors(missing),
			orElses(missing),
		];

		// Then: each holds both results
		assertType<IsExact<typeof results, Result<number, NotFound>[][]>>(true);

		assertEquals(
			results.map((pair) => pair.map((result) => result.isOk())),
			[
				[true, true],
				[true, true],
				[false, true],
				[false, true],
			],
			"each should hold the open step's result, then the declared one's",
		);
	});

	await t.step("a ternary of the two takes another step", () => {
		// Given: helpers that take a declared step or not, then another, one
		// per method
		const ands = <T, E>({ result, value, other, ready }: Parts<T, E>) => {
			const kept = result.and(Ok(value));

			return (ready ? kept.and(other) : kept).and(other);
		};
		const andThens = <T, E>({ result, next, ready }: Parts<T, E>) => {
			const kept = result.andThen((held) => Ok(held));

			return (ready ? kept.andThen(next) : kept).andThen(next);
		};
		const ors = <T, E>({ result, error, other, ready }: Parts<T, E>) => {
			const kept = result.or(Err(error));

			return (ready ? kept.or(other) : kept).or(other);
		};
		const orElses = <T, E>({ result, rescue, ready }: Parts<T, E>) => {
			const kept = result.orElse((held) => Err(held));

			return (ready ? kept.orElse(rescue) : kept).orElse(rescue);
		};

		// When: calling them
		const results = [
			ands(found),
			andThens(found),
			ors(missing),
			orElses(missing),
		];

		// Then: each ends with the last step's result
		assertType<IsExact<typeof results, Result<number, NotFound>[]>>(true);

		assertEquals(
			results.map((result) => result.unwrap()),
			[LAST, LAST, LAST, LAST],
			"each should run its last step",
		);
	});

	await t.step("a reduce started by an open step takes declared ones", () => {
		// Given: helpers that fold a list's steps, one per method
		const ands = <T, E>({ result, value, other }: Parts<T, E>) => {
			return [() => other].reduce(
				(chained, step) => {
					return chained.and(step());
				},
				result.and(Ok(value)),
			);
		};
		const andThens = <T, E>({ result, next }: Parts<T, E>) => {
			return [next].reduce(
				(chained, step) => {
					return chained.andThen(step);
				},
				result.andThen((held) => Ok(held)),
			);
		};
		const ors = <T, E>({ result, error, other }: Parts<T, E>) => {
			return [() => other].reduce(
				(chained, step) => {
					return chained.or(step());
				},
				result.or(Err(error)),
			);
		};
		const orElses = <T, E>({ result, rescue }: Parts<T, E>) => {
			return [rescue].reduce(
				(chained, step) => {
					return chained.orElse(step);
				},
				result.orElse((held) => Err(held)),
			);
		};

		// When: calling them
		const results = [
			ands(found),
			andThens(found),
			ors(missing),
			orElses(missing),
		];

		// Then: each ends with the last step's result
		assertType<IsExact<typeof results, Result<number, NotFound>[]>>(true);

		assertEquals(
			results.map((result) => result.unwrap()),
			[LAST, LAST, LAST, LAST],
			"each should run its last step",
		);
	});

	await t.step("none of them takes another type", () => {
		// When: writing each with a step of another type
		const calls = [
			<T, E, F>({ result, value }: Parts<T, E>, other: Result<T, F>) => {
				let chained = result.and(Ok(value));
				// @ts-expect-error: F isn't E
				chained = other.and(other);

				return chained;
			},
			<T, E, F>({ result }: Parts<T, E>, next: () => Result<T, F>) => {
				let chained = result.andThen((held) => Ok(held));
				for (const step of [next]) {
					// @ts-expect-error: F isn't E
					chained = chained.andThen(step);
				}

				return chained;
			},
			<T, U, E>({ result, error }: Parts<T, E>, other: Result<U, E>) => {
				const results = [result.or(Err(error))];
				// @ts-expect-error: U isn't T
				results.push(other.or(other));

				return results;
			},
			<T, E>({ result, rescue, ready }: Parts<T, E>) => {
				const kept = result.orElse((held) => Err(held));

				// @ts-expect-error: null isn't T
				return (ready ? kept.orElse(rescue) : kept).orElse(() => Ok(null));
			},
			<T, E, F>({ result }: Parts<T, E>, next: () => Result<T, F>) => {
				return [next].reduce(
					// @ts-expect-error: F isn't E
					(chained, step) => chained.andThen(step),
					result.andThen((held) => Ok(held)),
				);
			},
		];

		// Then: none compiles
		assertEquals(calls.length, 5, "each mismatch should only be written");
	});
});

Deno.test("explicit type arguments keep their positions", () => {
	// Given: a lookup that can miss
	const found = Ok<number, NotFound>(1);

	// When: naming the next value, then also the receiver's error, and the
	// fallback's error, then also the receiver's value
	const next = found.andThen<string>((n) => Ok(String(n)));
	const widened = found.andThen<never, NotFound | Denied>(() => {
		return Err(new Denied());
	});
	const refused = found.orElse<Denied>(() => Err(new Denied()));
	const nullable = found.or<never, number | null>(Ok(null));

	// Then: each is what was named
	assertType<IsExact<typeof next, Result<string, NotFound>>>(true);
	assertType<IsExact<typeof widened, Result<never, NotFound | Denied>>>(true);
	assertType<IsExact<typeof refused, Result<number, Denied>>>(true);
	assertType<IsExact<typeof nullable, Result<number | null, never>>>(true);

	// When: naming only the next value where the receiver has no error
	// @ts-expect-error: the unnamed error is the receiver's, never
	const unnamed = (): unknown => Ok(1).and<number>(Err(new NotFound()));

	// Then: it doesn't compile
	assertEquals(typeof unnamed, "function", "it should only be written");
});

Deno.test("main's Results keep their variance, and still fit mini's", () => {
	// Given: a narrow Result
	const narrow = Ok<"x", NotFound>("x");

	// When: using it where a wider one, or mini's, is expected
	const wide: Result<string, NotFound | Denied> = narrow;
	const inMini: mini.Result<string, NotFound | Denied> = narrow;

	// Then: it fits
	assertEquals(
		[wide.unwrap(), inMini],
		["x", narrow],
		"widening should keep the value",
	);

	// Then: a wider one doesn't fit the narrow type
	// @ts-expect-error: a string isn't "x"
	const _narrowed: Result<"x", NotFound> = Ok<string, NotFound>("x");
	// @ts-expect-error: a Denied isn't a NotFound
	const _narrowedError: Result<"x", NotFound> = Ok<"x", NotFound | Denied>("x");
});

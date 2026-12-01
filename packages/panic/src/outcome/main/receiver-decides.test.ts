/**
 * What main `Outcome`'s methods accept where their receiver and their
 * argument both have a type, and the exact type they return: the receiver's
 * value, error or payload is kept, and the argument supplies it only where
 * the receiver's is `never`. So a call never makes a union.
 */

import type { Either } from "@sekhmet/enum/either";
import * as resultMain from "@sekhmet/enum/result";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type * as mini from "../mini/mod.ts";
import { Err, Ok, Outcome, Panicked } from "./mod.ts";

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

/** A payload a lookup throws. */
class Crash extends Error {
	/** The exit code it would give */
	readonly code = 1;
}

/** What a drawing holds: a type a step's literal must fit. */
type Shape =
	| { readonly kind: "circle"; readonly radius: number }
	| { readonly kind: "square"; readonly side: number };
// {}

/** `any`, as untyped code hands it over. */
type Any = ReturnType<typeof JSON.parse>;

/** A lookup that can miss and crash, and has the value 1. */
function find(): Outcome<number, NotFound, Crash> {
	return Ok(1);
}

/** A lookup that missed. */
function miss(): Outcome<number, NotFound, Crash> {
	return Err(new NotFound());
}

/** A lookup that crashed. */
function crash(): Outcome<number, NotFound, Crash> {
	return Panicked(new Crash());
}

/** An Outcome of two arms, as a helper with no annotation returns it. */
function twoArms(ok: boolean) {
	return ok ? Ok(2) : Err(new NotFound());
}

/** An Outcome of all three arms, as a helper with no annotation returns it. */
function threeArms(kind: "ok" | "err" | "panicked") {
	if (kind === "ok") return Ok(2);
	return kind === "err" ? Err(new NotFound()) : Panicked(new Crash());
}

/** A step whose value, error and payload nothing fixes but its caller. */
function parse<T, E, P>(value: T): Outcome<T, E, P> {
	return Ok<T, E, P>(value);
}

/** A recovery whose value, error and payload nothing fixes but its caller. */
function refuse<T, E, P>(error: E): Outcome<T, E, P> {
	return Err<T, E, P>(error);
}

Deno.test("a step supplies the type of a receiver that has none", () => {
	// Given: an Ok with no error or payload, and an Err with no value
	const ok = Ok(1);
	const err = Err("x");

	// When: each is followed or recovered by a step that has one
	const failed = ok.andThen(() => Err(new NotFound()));
	const failedBy = ok.and(Err(new NotFound()));
	const crashed = ok.andThen(() => Panicked(new Crash()));
	const recovered = err.orElse(() => Ok(1));
	const recoveredBy = err.or(Ok(1));
	const rescued = Panicked(new Crash()).recover(() => resultMain.Ok(1));

	// Then: the step decides the type the receiver leaves open
	assertType<IsExact<typeof failed, Outcome<never, NotFound, never>>>(true);
	assertType<IsExact<typeof failedBy, Outcome<never, NotFound, never>>>(true);
	assertType<IsExact<typeof crashed, Outcome<never, never, Crash>>>(true);
	assertType<IsExact<typeof recovered, Outcome<number, never, never>>>(true);
	assertType<IsExact<typeof recoveredBy, Outcome<number, never, never>>>(true);
	assertType<
		IsExact<typeof rescued, Outcome<number, Either<never, never>, never>>
	>(true);

	assertEquals(
		[recovered.unwrap(), recoveredBy.unwrap(), rescued.unwrap()],
		[1, 1, 1],
		"each recovery should hold the step's value",
	);

	// When: the step is the one that leaves it open
	const kept = find().andThen((n) => Ok(String(n)));
	const keptBy = find().and(Err(new NotFound()));
	const keptValue = find().orElse((error) => Err(error.id));
	const keptValueBy = find().or(Err("x"));
	const keptRescue = find().recover(() => resultMain.Err("x"));

	// Then: the receiver decides
	assertType<IsExact<typeof kept, Outcome<string, NotFound, Crash>>>(true);
	assertType<IsExact<typeof keptBy, Outcome<never, NotFound, Crash>>>(true);
	assertType<IsExact<typeof keptValue, Outcome<number, string, Crash>>>(true);
	assertType<IsExact<typeof keptValueBy, Outcome<number, string, Crash>>>(true);
	assertType<
		IsExact<typeof keptRescue, Outcome<number, Either<NotFound, string>, never>>
	>(true);
});

Deno.test("a receiver open in one type and fixed in the other decides each alone", () => {
	// Given: receivers with only a payload, only an error, and only a value open
	const noError: Outcome<number, never, Crash> = Ok(1);
	const noPayload: Outcome<number, NotFound, never> = Ok(1);
	const noValue: Outcome<never, NotFound, Crash> = Err(new NotFound());
	const lookUp = (): Outcome<string, NotFound | Denied, Crash> => Ok("a");
	const crashes = (): Outcome<string, NotFound, Crash | Denied> => Ok("a");
	const holds = (): Outcome<NotFound | Denied, string, Crash> => Err("x");

	// When: each is followed by a step that fills the open one and fits the other
	const failed = noError.andThen(() => Err(new NotFound()));
	const failedBy = noError.and(lookUp());
	const failedWith = noError.andThen(lookUp);
	const crashed = noPayload.andThen(() => Panicked(new Crash()));
	const crashedBy = noPayload.and(crashes());
	const crashedWith = noPayload.andThen(crashes);
	const recovered = noValue.orElse((error) => Ok(error.id));
	const recoveredBy = noValue.or(holds());
	const recoveredWith = noValue.orElse(holds);
	const branching = noPayload.andThen((n) => {
		if (n > 1) return Ok("a");
		return n > 0 ? Err(new NotFound()) : Panicked(new Crash());
	});

	// Then: the step decides the open one, and the receiver the fixed one
	assertType<IsExact<typeof failed, Outcome<never, NotFound, Crash>>>(true);
	assertType<
		IsExact<typeof failedBy, Outcome<string, NotFound | Denied, Crash>>
	>(true);
	assertType<
		IsExact<typeof failedWith, Outcome<string, NotFound | Denied, Crash>>
	>(true);
	assertType<IsExact<typeof crashed, Outcome<never, NotFound, Crash>>>(true);
	assertType<
		IsExact<typeof crashedBy, Outcome<string, NotFound, Crash | Denied>>
	>(true);
	assertType<
		IsExact<typeof crashedWith, Outcome<string, NotFound, Crash | Denied>>
	>(true);
	assertType<IsExact<typeof recovered, Outcome<string, never, Crash>>>(true);
	assertType<
		IsExact<typeof recoveredBy, Outcome<NotFound | Denied, string, Crash>>
	>(true);
	assertType<
		IsExact<typeof recoveredWith, Outcome<NotFound | Denied, string, Crash>>
	>(true);
	assertType<IsExact<typeof branching, Outcome<string, NotFound, Crash>>>(true);

	// When: writing a step that fills the open one but misses the other
	const calls = [
		// @ts-expect-error: a Denied isn't a Crash
		(): unknown => noError.andThen(() => Panicked(new Denied())),
		// @ts-expect-error: nor is one arm of a step that also fills the error
		(): unknown => noError.and(crashes()),
		// @ts-expect-error: a Denied isn't a NotFound
		(): unknown => noPayload.andThen(() => Err(new Denied())),
		// @ts-expect-error: nor is one arm of a step that also fills the payload
		(): unknown => noPayload.and(lookUp()),
		// @ts-expect-error: a Denied isn't a Crash
		(): unknown => noValue.orElse(() => Panicked(new Denied())),
	];

	// Then: none compiles
	assertEquals(calls.length, 5, "each mismatch should only be written");
});

Deno.test("a boundary's unknown payload holds any step's", () => {
	// Given: what a boundary catches, with no error and an unknown payload
	const caught: Outcome<number, never> = Ok(1);

	// When: following it with steps that fail, panic or do neither
	const failed = caught.andThen(() => Err(new NotFound()));
	const crashed = caught.andThen(() => Panicked(new Crash()));
	const parsed = caught.andThen((n) => parse(n));

	// Then: the payload stays unknown, and only the error is decided
	assertType<IsExact<typeof failed, Outcome<never, NotFound, unknown>>>(true);
	assertType<IsExact<typeof crashed, Outcome<never, never, unknown>>>(true);
	assertType<IsExact<typeof parsed, Outcome<number, never, unknown>>>(true);

	// Then: a negative control, since IsExact tells never from unknown
	assertType<IsExact<typeof parsed, Outcome<number, unknown, unknown>>>(false);
});

Deno.test("a step's declared union is kept whole where the receiver has no type", async (t) => {
	await t.step("unrelated classes", () => {
		// Given: steps declared to fail, panic or hold one of two
		const fails = Ok<string, NotFound | Denied, Crash | Denied>("a");
		const holds = Err<NotFound | Denied, string, Crash | Denied>("x");
		const rescues = resultMain.Ok<NotFound | Denied, string>(new Denied());

		// When: they follow an Ok by value, by callback, by name and by one arm
		const withAnd = Ok(1).and(fails);
		const withAndThen = Ok(1).andThen(() => fails);
		const byName = Ok(1).andThen(
			(_: number): Outcome<string, NotFound | Denied, Crash | Denied> => fails,
		);
		const branching = Ok(1).andThen((n) => (n > 0 ? fails : Ok("b")));
		const again = withAnd.and(fails).andThen(() => fails);

		// When: they recover an Err, or a Panicked
		const withOr = Err(1).or(holds);
		const withOrElse = Err(1).orElse(() => holds);
		const rescued = Panicked(1).recover(() => rescues);

		// Then: the chain has both
		type Failing = Outcome<string, NotFound | Denied, Crash | Denied>;
		type Holding = Outcome<NotFound | Denied, string, Crash | Denied>;
		type Rescued = Outcome<NotFound | Denied, Either<never, string>, never>;
		assertType<IsExact<typeof withAnd, Failing>>(true);
		assertType<IsExact<typeof withAndThen, Failing>>(true);
		assertType<IsExact<typeof byName, Failing>>(true);
		assertType<IsExact<typeof branching, Failing>>(true);
		assertType<IsExact<typeof again, Failing>>(true);
		assertType<IsExact<typeof withOr, Holding>>(true);
		assertType<IsExact<typeof withOrElse, Holding>>(true);
		assertType<IsExact<typeof rescued, Rescued>>(true);

		// Then: a negative control: neither member is dropped
		assertType<IsExact<typeof withAnd, Outcome<string, NotFound, Crash>>>(
			false,
		);
	});

	await t.step("two where Timeout fits Missing, which neither absorbs", () => {
		// Given: the same steps, over classes where one fits the other
		type Either2 = Missing | Timeout;
		const fails = Ok<string, Either2, Either2>("a");
		const holds = Err<Either2, string, Either2>("x");
		const rescues = resultMain.Ok<Either2, string>(new Timeout());

		// When: they fill an open receiver
		const withAnd = Ok(1).and(fails);
		const withAndThen = Ok(1).andThen(() => fails);
		const withOr = Err(1).or(holds);
		const withOrElse = Err(1).orElse(() => holds);
		const rescued = Panicked(1).recover(() => rescues);

		// Then: both are kept, though TypeScript could reduce them to Missing
		type Failing = Outcome<string, Either2, Either2>;
		type Holding = Outcome<Either2, string, Either2>;
		type Rescued = Outcome<Either2, Either<never, string>, never>;
		assertType<IsExact<typeof withAnd, Failing>>(true);
		assertType<IsExact<typeof withAndThen, Failing>>(true);
		assertType<IsExact<typeof withOr, Holding>>(true);
		assertType<IsExact<typeof withOrElse, Holding>>(true);
		assertType<IsExact<typeof rescued, Rescued>>(true);

		// Then: a negative control
		assertType<IsExact<typeof withAnd, Outcome<string, Missing, Missing>>>(
			false,
		);
	});

	await t.step("tagged objects, primitives and tuples", () => {
		// Given: steps over types TypeScript may infer member by member
		type Tuple = [number] | [string, string];
		type Primitive = string | number | null;
		const fails = Ok<string, Shape, Tuple>("a");
		const holds = Err<Primitive, string, Shape>("x");

		// When: they fill an open receiver
		const withAnd = Ok(1).and(fails);
		const withAndThen = Ok(1).andThen(() => fails);
		const withOr = Err(1).or(holds);
		const withOrElse = Err(1).orElse(() => holds);

		// Then: each union is whole
		assertType<IsExact<typeof withAnd, Outcome<string, Shape, Tuple>>>(true);
		assertType<IsExact<typeof withAndThen, Outcome<string, Shape, Tuple>>>(
			true,
		);
		assertType<IsExact<typeof withOr, Outcome<Primitive, string, Shape>>>(true);
		assertType<IsExact<typeof withOrElse, Outcome<Primitive, string, Shape>>>(
			true,
		);
	});
});

Deno.test("a step whose own types nothing fixes takes the receiver's, or never", () => {
	// Given: an Ok with no error or payload, and an Err with no value
	const ok = Ok(1);
	const err = Err("x");

	// When: such steps follow the Ok, or recover the Err
	const parsed = ok.andThen((n) => parse(n));
	const parsedBy = ok.and(parse("a"));
	const branching = ok.andThen((n) => {
		return n > 0 ? parse(n) : Err(new NotFound());
	});
	const refused = err.orElse((error) => refuse(error));
	const refusedBy = err.or(refuse("y"));

	// Then: they can't fail, panic or hold a value, unless an arm says so
	assertType<IsExact<typeof parsed, Outcome<number, never, never>>>(true);
	assertType<IsExact<typeof parsedBy, Outcome<string, never, never>>>(true);
	assertType<IsExact<typeof branching, Outcome<number, NotFound, never>>>(true);
	assertType<IsExact<typeof refused, Outcome<never, string, never>>>(true);
	assertType<IsExact<typeof refusedBy, Outcome<never, string, never>>>(true);

	// Then: a negative control: unknown would accept any later step
	assertType<IsExact<typeof parsed, Outcome<number, unknown, unknown>>>(false);

	// When: a step that can fail follows, then one that fails another way
	const missing = parsed.andThen(() => Err(new NotFound()));
	// @ts-expect-error: the chain fails with NotFound
	const mismatched = (): unknown => missing.andThen(() => Err(new Denied()));

	// Then: the first decides, and the second must fit it
	assertType<IsExact<typeof missing, Outcome<never, NotFound, never>>>(true);

	assertEquals(typeof mismatched, "function", "it should only be written");

	// When: the receiver has types, as declared, by name, or from its arms
	const kept = find().andThen((n) => parse(n));
	const keptByName = find().andThen(parse);
	const keptArms = twoArms(true).andThen((n) => parse(n));
	const keptRefusal = find().orElse((error) => refuse(error));

	// Then: they are kept
	assertType<IsExact<typeof kept, Outcome<number, NotFound, Crash>>>(true);
	assertType<IsExact<typeof keptByName, Outcome<number, NotFound, Crash>>>(
		true,
	);
	assertType<IsExact<typeof keptArms, Outcome<number, NotFound, never>>>(true);
	assertType<IsExact<typeof keptRefusal, Outcome<number, NotFound, Crash>>>(
		true,
	);
});

Deno.test("a receiver's type is kept, whatever the step could have inferred", () => {
	// Given: receivers whose types say more than a step's literal does
	type Named = { id: number; name?: string };
	type Pair = [number, string];
	const counts: Outcome<Map<string, number>, NotFound> = Err(new NotFound());
	const named: Outcome<Named, NotFound> = Err(new NotFound());
	const mode: Outcome<"on" | "off", NotFound> = Err(new NotFound());
	const shape: Outcome<Shape, NotFound> = Err(new NotFound());
	const pair: Outcome<Pair, NotFound> = Err(new NotFound());
	const failing: Outcome<number, Map<string, number>, Shape> = Ok(1);

	// When: each is given a step by value, by callback and as a rescue
	const emptied = counts.or(Ok(new Map()));
	const emptiedLater = counts.orElse(() => Ok(new Map()));
	const emptiedRescue = counts.recover(() => resultMain.Ok(new Map()));
	const anonymous = named.or(Ok({ id: 1 }));
	const anonymousLater = named.orElse(() => Ok({ id: 1 }));
	const anonymousRescue = named.recover(() => resultMain.Ok({ id: 1 }));
	const off = mode.or(Ok("off"));
	const offLater = mode.orElse((e) => (e.id ? Ok("off") : Err(e)));
	const offRescue = mode.recover(() => resultMain.Ok("off"));
	const circle = shape.or(Ok({ kind: "circle", radius: 1 }));
	const circleLater = shape.orElse((e) => {
		return Ok({ kind: "circle", radius: e.id.length });
	});
	const circleRescue = shape.recover(() => {
		return resultMain.Ok({ kind: "circle", radius: 1 });
	});
	const tuple = pair.or(Ok([1, "a"]));
	const tupleLater = pair.orElse((error) => Ok([1, error.id]));
	const failed = failing.and(Err(new Map()));
	const failedLater = failing.andThen(() => Err(new Map()));
	const crashed = failing.and(Panicked({ kind: "square", side: 1 }));
	const crashedLater = failing.andThen((side) => {
		return Panicked({ kind: "square", side });
	});

	// Then: each result has exactly the receiver's type
	type Rescue<T> = Outcome<T, Either<NotFound, never>, never>;
	type Counts = Map<string, number>;
	assertType<IsExact<typeof emptied, Outcome<Counts, never>>>(true);
	assertType<IsExact<typeof emptiedLater, Outcome<Counts, never>>>(true);
	assertType<IsExact<typeof emptiedRescue, Rescue<Counts>>>(true);
	assertType<IsExact<typeof anonymous, Outcome<Named, never>>>(true);
	assertType<IsExact<typeof anonymousLater, Outcome<Named, never>>>(true);
	assertType<IsExact<typeof anonymousRescue, Rescue<Named>>>(true);
	assertType<IsExact<typeof off, Outcome<"on" | "off", never>>>(true);
	assertType<IsExact<typeof offLater, Outcome<"on" | "off", NotFound>>>(true);
	assertType<IsExact<typeof offRescue, Rescue<"on" | "off">>>(true);
	assertType<IsExact<typeof circle, Outcome<Shape, never>>>(true);
	assertType<IsExact<typeof circleLater, Outcome<Shape, never>>>(true);
	assertType<IsExact<typeof circleRescue, Rescue<Shape>>>(true);
	assertType<IsExact<typeof tuple, Outcome<Pair, never>>>(true);
	assertType<IsExact<typeof tupleLater, Outcome<Pair, never>>>(true);
	assertType<IsExact<typeof failed, Outcome<never, Counts, Shape>>>(true);
	assertType<IsExact<typeof failedLater, Outcome<never, Counts, Shape>>>(true);
	assertType<IsExact<typeof crashed, Outcome<never, Counts, Shape>>>(true);
	assertType<IsExact<typeof crashedLater, Outcome<never, Counts, Shape>>>(true);

	// Then: a negative control, since IsExact tells any apart
	assertType<IsExact<typeof emptied, Outcome<Map<Any, Any>, never>>>(false);
});

Deno.test("a step of another type is rejected, never joined", () => {
	// Given: receivers of one type each
	const missing: Outcome<number, "missing", Crash> = Ok(1);
	const mode: Outcome<"on" | "off", NotFound> = Err(new NotFound());
	const shape: Outcome<Shape, NotFound> = Err(new NotFound());
	const timeout: Outcome<Timeout, Timeout, Timeout> = Err(new Timeout());

	// When: writing a step that doesn't fit each
	const calls = [
		// @ts-expect-error: a Denied isn't a NotFound
		(): unknown => find().and(Err(new Denied())),
		// @ts-expect-error: nor is one from a callback
		(): unknown => find().andThen(() => Err(new Denied())),
		// @ts-expect-error: nor is one arm of a callback's
		(): unknown => find().andThen((n) => (n > 0 ? Ok(n) : Err(new Denied()))),
		// @ts-expect-error: a declared union has more than a NotFound
		(): unknown => find().and(Ok<1, NotFound | Denied>(1)),
		// @ts-expect-error: a Denied isn't a Crash
		(): unknown => find().and(Panicked(new Denied())),
		// @ts-expect-error: nor is one from a callback
		(): unknown => find().andThen(() => Panicked(new Denied())),
		// @ts-expect-error: nor is one from a fallback
		(): unknown => find().or(Panicked(new Denied())),
		// @ts-expect-error: nor is one from a fallback's callback
		(): unknown => find().orElse(() => Panicked(new Denied())),
		// @ts-expect-error: "denied" isn't "missing"
		(): unknown => missing.and(Ok<number, "denied">(1)),
		// @ts-expect-error: nor is one from a callback
		(): unknown => missing.andThen(() => Err("denied")),
		// @ts-expect-error: a string isn't a number
		(): unknown => find().or(Ok("a")),
		// @ts-expect-error: nor is one from a callback
		(): unknown => find().orElse(() => Ok("a")),
		// @ts-expect-error: nor is one a panic is recovered as
		(): unknown => find().recover(() => resultMain.Ok("a")),
		// @ts-expect-error: null isn't a number
		(): unknown => find().or(Ok(null)),
		// @ts-expect-error: undefined isn't a number
		(): unknown => find().orElse(() => Ok(undefined)),
		// @ts-expect-error: nor is null as a panic's recovery
		(): unknown => find().recover(() => resultMain.Ok(null)),
		// @ts-expect-error: null isn't a NotFound
		(): unknown => find().andThen(() => Err(null)),
		// @ts-expect-error: a misspelled mode
		(): unknown => mode.or(Ok("oof")),
		// @ts-expect-error: a misspelled mode from a callback
		(): unknown => mode.orElse(() => Ok("oof")),
		// @ts-expect-error: a misspelled mode from a panic's recovery
		(): unknown => mode.recover(() => resultMain.Ok("oof")),
		// @ts-expect-error: a misspelled variant
		(): unknown => shape.or(Ok({ kind: "circel", radius: 1 })),
		// @ts-expect-error: a misspelled variant from a callback
		(): unknown => shape.orElse(() => Ok({ kind: "circel", radius: 1 })),
		(): unknown => {
			// @ts-expect-error: a misspelled variant from a panic's recovery
			return shape.recover(() => resultMain.Ok({ kind: "circel", radius: 1 }));
		},
		// @ts-expect-error: a Missing has no ms, though a Timeout fits a Missing
		(): unknown => timeout.and(Err(new Missing())),
		// @ts-expect-error: nor as a payload
		(): unknown => timeout.andThen(() => Panicked(new Missing())),
		// @ts-expect-error: nor as a value
		(): unknown => timeout.or(Ok(new Missing())),
		// @ts-expect-error: nor as a panic's recovery
		(): unknown => timeout.recover(() => resultMain.Ok(new Missing())),
		// @ts-expect-error: an unknown may not be a number
		(): unknown => find().or(Ok<unknown>(1)),
		// @ts-expect-error: an unknown may not be a Crash
		(): unknown => find().and(Ok<1, NotFound, unknown>(1)),
		// @ts-expect-error: an annotation on the result doesn't widen the receiver
		(): Outcome<number | null, never> => find().or(Ok(null)),
	];

	// Then: none compiles
	assertEquals(calls.length, 30, "each mismatch should only be written");

	// When: a step fits a wider receiver
	const wide: Outcome<Missing, Missing, Missing> = Err(new Missing());
	const wider = wide.andThen(() => Err(new Timeout()));
	const widerValue = wide.or(Ok(new Timeout()));
	const widerRescue = wide.recover(() => resultMain.Ok(new Timeout()));

	// Then: it is accepted, and the receiver's type kept
	assertType<IsExact<typeof wider, Outcome<never, Missing, Missing>>>(true);
	assertType<IsExact<typeof widerValue, Outcome<Missing, never, Missing>>>(
		true,
	);
	assertType<
		IsExact<typeof widerRescue, Outcome<Missing, Either<Missing, never>, never>>
	>(true);
});

Deno.test("a conditional's arms infer exactly in every combinator", () => {
	// Given: an Outcome of two arms, and one of all three
	const two = twoArms(true);
	const found = threeArms("ok");
	const missed = threeArms("err");
	const bug = threeArms("panicked");

	// When: calling each method on the two
	const and2 = two.and(Ok("a"));
	const then2 = two.andThen((n) => Ok(n * 2));
	const or2 = two.or(Ok(0));
	const orElse2 = two.orElse((error) => Ok(error.id.length));
	const recover2 = two.recover(() => resultMain.Ok(0));

	// Then: each takes the Ok arm's value and the Err arm's error
	assertType<IsExact<typeof and2, Outcome<string, NotFound, never>>>(true);
	assertType<IsExact<typeof then2, Outcome<number, NotFound, never>>>(true);
	assertType<IsExact<typeof or2, Outcome<number, never, never>>>(true);
	assertType<IsExact<typeof orElse2, Outcome<number, never, never>>>(true);
	recover2 satisfies Outcome<number, Either<NotFound, never>, never>;

	// When: calling each on the three
	const withAnd = found.and(Ok("a"));
	const withAndThen = found.andThen((n) => Ok(n * 2));
	const withArms = found.andThen(() => threeArms("err"));
	const withOr = missed.or(Ok(0));
	const withOrElse = missed.orElse((error) => Ok(error.id.length));
	const recovered = bug.recover((payload) => resultMain.Ok(payload.code));

	// Then: the Panicked arm's payload is there too
	assertType<IsExact<typeof withAnd, Outcome<string, NotFound, Crash>>>(true);
	assertType<IsExact<typeof withAndThen, Outcome<number, NotFound, Crash>>>(
		true,
	);
	assertType<IsExact<typeof withArms, Outcome<number, NotFound, Crash>>>(true);
	assertType<IsExact<typeof withOr, Outcome<number, never, Crash>>>(true);
	assertType<IsExact<typeof withOrElse, Outcome<number, never, Crash>>>(true);
	recovered satisfies Outcome<number, Either<NotFound, never>, never>;

	assertEquals(
		[withAndThen.unwrap(), withOr.unwrap(), recovered.unwrap()],
		[4, 0, 1],
		"each arm should run its own step",
	);

	// When: writing a step that misses an arm's type
	const calls = [
		// @ts-expect-error: the Err arm holds a NotFound
		(): unknown => found.and(Err(new Denied())),
		// @ts-expect-error: the Panicked arm holds a Crash
		(): unknown => found.andThen(() => Panicked(new Denied())),
		// @ts-expect-error: the Ok arm holds a number
		(): unknown => found.or(Ok("a")),
		// @ts-expect-error: nor does a callback change it
		(): unknown => found.orElse(() => Ok("a")),
		// @ts-expect-error: nor does a panic's recovery
		(): unknown => found.recover(() => resultMain.Ok("a")),
	];

	// Then: none compiles
	assertEquals(calls.length, 5, "each mismatch should only be written");
});

Deno.test("a union of Outcomes takes a step that shares what its arms agree on", () => {
	// Given: Outcomes with one of two values, errors or payloads
	type ByValue =
		| Outcome<string, NotFound, Crash>
		| Outcome<number, NotFound, Crash>;
	// {}
	type ByError =
		| Outcome<number, NotFound, Crash>
		| Outcome<number, Denied, Crash>;
	// {}
	type ByPayload =
		| Outcome<number, NotFound, Crash>
		| Outcome<number, NotFound, Denied>;
	// {}
	const value = (): ByValue => Ok<number, NotFound>(1);
	const error = (): ByError => Err<number, Denied>(new Denied());
	const payload = (): ByPayload => {
		return Panicked<number, NotFound, Crash>(new Crash());
	};

	// When: sharing what each agrees on
	const chained = value().andThen((held) => Ok(held));
	const defaulted = error().or(Ok(2));
	const refused = error().orElse((held) => Err(held));
	const rescued = payload().recover(() => resultMain.Ok(2));

	// Then: a callback is handed what either arm holds
	assertType<
		IsExact<typeof chained, Outcome<string | number, NotFound, Crash>>
	>(true);
	assertType<IsExact<typeof defaulted, Outcome<number, never, Crash>>>(true);
	assertType<
		IsExact<typeof refused, Outcome<number, NotFound | Denied, Crash>>
	>(true);
	assertType<
		IsExact<typeof rescued, Outcome<number, Either<NotFound, never>, never>>
	>(true);

	// When: sharing what they disagree on
	const calls = [
		// @ts-expect-error: and's error can't be both NotFound and Denied
		(): unknown => error().and(Ok("a")),
		// @ts-expect-error: andThen's payload can't be both Crash and Denied
		(): unknown => payload().andThen((n) => Ok(n)),
		// @ts-expect-error: or's value can't be both a string and a number
		(): unknown => value().or(Ok("a")),
		// @ts-expect-error: orElse's payload can't be both Crash and Denied
		(): unknown => payload().orElse(() => Ok(2)),
		// @ts-expect-error: recover's value can't be both a string and a number
		(): unknown => value().recover(() => resultMain.Ok("a")),
	];

	// Then: none compiles
	assertEquals(calls.length, 5, "each mismatch should only be written");
});

Deno.test("an Outcome narrowed to Ok has no error or payload, and keeps its value", () => {
	// Given: a lookup known to be Ok, and a label known to be a string
	const found = find();
	const label: Outcome<number | string, NotFound, Crash> = Ok("a");

	assert(found.isOk(), "the lookup should be Ok");

	assert(
		label.isOkAnd((value) => typeof value === "string"),
		"the label should be a string",
	);

	// When: chaining both
	const denied = found.andThen(() => Err(new Denied()));
	const deniedBy = found.and(Ok<string, Denied, Denied>("a"));
	const kept = found.or(Err(new Denied()));
	const keptElse = found.orElse(() => Ok(2));
	const rescued = found.recover(() => resultMain.Ok(2));
	const parsed = found.andThen((n) => parse(n));
	const size = label.andThen((text) => Ok(text.length));
	const renamed = label.and(Panicked(new Denied()));
	const relabelled = label.or(Ok("b"));
	const relabelledElse = label.orElse(() => Ok("b"));
	const rescuedLabel = label.recover(() => resultMain.Ok("b"));

	// Then: the step decides the error and the payload
	type Rescue<T> = Outcome<T, Either<never, never>, never>;
	assertType<IsExact<typeof denied, Outcome<never, Denied, never>>>(true);
	assertType<IsExact<typeof deniedBy, Outcome<string, Denied, Denied>>>(true);
	assertType<IsExact<typeof kept, Outcome<number, Denied, never>>>(true);
	assertType<IsExact<typeof keptElse, Outcome<number, never, never>>>(true);
	assertType<IsExact<typeof rescued, Rescue<number>>>(true);
	assertType<IsExact<typeof parsed, Outcome<number, never, never>>>(true);
	assertType<IsExact<typeof size, Outcome<number, never, never>>>(true);
	assertType<IsExact<typeof renamed, Outcome<never, never, Denied>>>(true);
	assertType<IsExact<typeof relabelled, Outcome<string, never, never>>>(true);
	assertType<IsExact<typeof relabelledElse, Outcome<string, never, never>>>(
		true,
	);
	assertType<IsExact<typeof rescuedLabel, Rescue<string>>>(true);

	// When: writing a step with another value
	const calls = [
		// @ts-expect-error: it still holds a number
		(): unknown => found.or(Ok("a")),
		// @ts-expect-error: it holds a string now
		(): unknown => label.orElse(() => Ok(1)),
		// @ts-expect-error: and a panic's recovery must too
		(): unknown => label.recover(() => resultMain.Ok(1)),
	];

	// Then: none compiles
	assertEquals(calls.length, 3, "each mismatch should only be written");
});

Deno.test("an Outcome narrowed to Err has no value or payload, and keeps its error", () => {
	// Given: two lookups known to have missed
	const missed = miss();
	const either: Outcome<number, NotFound | Denied, Crash> = Err(new NotFound());

	assert(missed.isErr(), "the lookup should be an Err");

	assert(
		either.isErrAnd((error) => error instanceof NotFound),
		"the error should be a NotFound",
	);

	// When: chaining and recovering both
	const kept = missed.andThen(() => Err(new NotFound()));
	const keptAnd = missed.and(Panicked(new Denied()));
	const named = missed.orElse((error) => Ok(error.id));
	const namedBy = missed.or(Ok("a"));
	const rescued = missed.recover(() => resultMain.Ok("a"));
	const keptEither = either.andThen(() => Err(new NotFound()));
	const keptEitherAnd = either.and(Ok("a"));
	const id = either.orElse((error) => Ok(error.id));
	const idBy = either.or(Ok("a"));
	const rescuedEither = either.recover(() => resultMain.Ok("a"));

	// Then: the step decides the value and the payload
	type Rescue<T> = Outcome<T, Either<NotFound, never>, never>;
	assertType<IsExact<typeof kept, Outcome<never, NotFound, never>>>(true);
	assertType<IsExact<typeof keptAnd, Outcome<never, NotFound, Denied>>>(true);
	assertType<IsExact<typeof named, Outcome<string, never, never>>>(true);
	assertType<IsExact<typeof namedBy, Outcome<string, never, never>>>(true);
	assertType<IsExact<typeof rescued, Rescue<string>>>(true);
	assertType<IsExact<typeof keptEither, Outcome<never, NotFound, never>>>(true);
	assertType<IsExact<typeof keptEitherAnd, Outcome<string, NotFound, never>>>(
		true,
	);
	assertType<IsExact<typeof id, Outcome<string, never, never>>>(true);
	assertType<IsExact<typeof idBy, Outcome<string, never, never>>>(true);
	assertType<IsExact<typeof rescuedEither, Rescue<string>>>(true);

	// When: writing a step that fails another way
	const calls = [
		// @ts-expect-error: it still holds a NotFound
		(): unknown => missed.and(Err(new Denied())),
		// @ts-expect-error: and only a NotFound now
		(): unknown => either.andThen(() => Err(new Denied())),
	];

	// Then: neither compiles
	assertEquals(calls.length, 2, "each mismatch should only be written");
});

Deno.test("an Outcome narrowed to Panicked has no value or error, and keeps its payload", () => {
	// Given: two lookups known to have crashed, one with an unknown payload
	const bug = crash();
	const caught: Outcome<number, NotFound> = Panicked(new Crash());

	assert(bug.isPanicked(), "the lookup should be Panicked");

	assert(
		caught.isPanickedAnd((payload) => payload instanceof Crash),
		"the payload should be a Crash",
	);

	// When: chaining and recovering both
	const denied = bug.andThen(() => Err(new Denied()));
	const deniedBy = bug.and(Ok<string, Denied>("a"));
	const named = bug.orElse(() => Ok("a"));
	const namedBy = bug.or(Ok("a"));
	const rescued = bug.recover((payload) => resultMain.Ok(payload.message));
	const caughtDenied = caught.andThen(() => Err(new Denied()));
	const caughtDeniedBy = caught.and(Err(new Denied()));
	const caughtNamed = caught.orElse(() => Ok("a"));
	const caughtNamedBy = caught.or(Ok("a"));
	const code = caught.recover((payload) => resultMain.Ok(payload.code));

	// Then: the step decides the value and the error
	type Rescue<T> = Outcome<T, Either<never, never>, never>;
	assertType<IsExact<typeof denied, Outcome<never, Denied, Crash>>>(true);
	assertType<IsExact<typeof deniedBy, Outcome<string, Denied, Crash>>>(true);
	assertType<IsExact<typeof named, Outcome<string, never, Crash>>>(true);
	assertType<IsExact<typeof namedBy, Outcome<string, never, Crash>>>(true);
	assertType<IsExact<typeof rescued, Rescue<string>>>(true);
	assertType<IsExact<typeof caughtDenied, Outcome<never, Denied, Crash>>>(true);
	assertType<IsExact<typeof caughtDeniedBy, Outcome<never, Denied, Crash>>>(
		true,
	);
	assertType<IsExact<typeof caughtNamed, Outcome<string, never, Crash>>>(true);
	assertType<IsExact<typeof caughtNamedBy, Outcome<string, never, Crash>>>(
		true,
	);
	assertType<IsExact<typeof code, Rescue<number>>>(true);

	// When: writing a step that panics another way
	const calls = [
		// @ts-expect-error: it still holds a Crash
		(): unknown => bug.andThen(() => Panicked(new Denied())),
		// @ts-expect-error: and only a Crash now
		(): unknown => caught.or(Panicked(new Denied())),
	];

	// Then: neither compiles
	assertEquals(calls.length, 2, "each mismatch should only be written");
});

Deno.test("an any argument doesn't change the receiver's type", () => {
	// Given: an Outcome and a Result of any
	const anything: Outcome<Any, Any, Any> = Ok("a");
	const anyResult: resultMain.Result<Any, Any> = resultMain.Ok("a");

	// When: combining them with a receiver that has types, and one that doesn't
	const kept = find().or(anything);
	const keptError = find().and(anything);
	const keptRescue = find().recover(() => anyResult);
	const open = Err("x").or(anything);
	const openError = Ok(1).andThen(() => anything);
	const fromAny = anything.andThen(() => Err(new NotFound()));

	// Then: the any is taken only where the receiver has no type
	assertType<IsExact<typeof kept, Outcome<number, Any, Crash>>>(true);
	assertType<IsExact<typeof keptError, Outcome<Any, NotFound, Crash>>>(true);
	assertType<
		IsExact<typeof keptRescue, Outcome<number, Either<NotFound, Any>, never>>
	>(true);
	assertType<IsExact<typeof open, Outcome<Any, Any, Any>>>(true);
	assertType<IsExact<typeof openError, Outcome<Any, Any, Any>>>(true);
	assertType<IsExact<typeof fromAny, Outcome<never, Any, Any>>>(true);

	// Then: a negative control, since IsExact tells any from number
	assertType<IsExact<typeof kept, Outcome<Any, Any, Crash>>>(false);
});

Deno.test("code generic over an Outcome's types chains, and returns without an annotation", () => {
	// Given: helpers generic over all three types
	const twice = <T, E, P>(
		outcome: Outcome<T, E, P>,
		next: (value: T) => Outcome<T, E, P>,
	): Outcome<T, E, P> => outcome.andThen(next).andThen(next);
	const inferred = <T, E, P>(
		outcome: Outcome<T, E, P>,
		next: (value: T) => mini.Outcome<T, E, P>,
	) => outcome.andThen(next).andThen(next);
	const annotated = <T, E, P>(
		outcome: Outcome<T, E, P>,
		next: (value: T) => Outcome<T, E, P>,
	): Outcome<T, E, P> => inferred(outcome, next);
	const mixed = <T, E, P>(
		outcome: Outcome<T, E, P>,
		value: T,
	): Outcome<T, E, P> => {
		const chained = outcome.andThen((held) => Ok(held));
		const failed = chained.orElse((error) => Err(error));

		return failed.and(outcome).or(Ok(value));
	};
	const opened = <T, E, P>(
		outcome: Outcome<T, never, never>,
		next: (value: T) => Outcome<T, E, P>,
	): Outcome<T, E, P> => outcome.andThen(next);
	const rescued = <T, E, P>(
		outcome: Outcome<T, E, P>,
		value: T,
	): Outcome<T, Either<E, never>, never> => {
		return outcome.recover(() => resultMain.Ok(value));
	};

	// When: calling them
	const increment = (n: number): Outcome<number, NotFound, Crash> => Ok(n + 1);
	const results = [
		twice(find(), increment),
		annotated(find(), increment),
		mixed(find(), 2),
		opened(Ok(1), increment),
	];

	// Then: each is an Outcome of them
	assertType<IsExact<typeof results, Outcome<number, NotFound, Crash>[]>>(true);

	assertEquals(
		[...results, rescued(crash(), 5)].map((outcome) => outcome.unwrap()),
		[3, 3, 1, 2, 5],
		"each should run its steps",
	);

	// When: a step has another type parameter, or a class
	const calls = [
		// @ts-expect-error: F isn't E
		<T, E, F>(o: Outcome<T, E>, s: Outcome<T, F>): unknown => o.and(s),
		<T, E, P, Q>(o: Outcome<T, E, P>, s: Outcome<T, E, Q>): unknown => {
			// @ts-expect-error: Q isn't P
			return o.andThen(() => s);
		},
		// @ts-expect-error: U isn't T
		<T, U, E>(o: Outcome<T, E>, s: Outcome<U, E>): unknown => o.or(s),
		// @ts-expect-error: a NotFound isn't E
		<T, E>(o: Outcome<T, E>): unknown => o.andThen(() => Err(new NotFound())),
		<T, E>(o: Outcome<T, E>): unknown => {
			// @ts-expect-error: a number isn't T
			return o.recover(() => resultMain.Ok(1));
		},
	];

	// Then: none compiles
	assertEquals(calls.length, 5, "each mismatch should only be written");
});

Deno.test("explicit type arguments keep their positions", () => {
	// Given: a lookup that can miss and crash
	const found = find();

	// When: naming the new type alone, as before
	const withAnd = found.and<string>(Ok("a"));
	const withAndThen = found.andThen<string>((n) => Ok(String(n)));
	const withOr = found.or<Denied>(Err(new Denied()));
	const withOrElse = found.orElse<Denied>(() => Err(new Denied()));
	const recovered = found.recover<string>(() => resultMain.Err("x"));

	// Then: the rest are the receiver's
	assertType<IsExact<typeof withAnd, Outcome<string, NotFound, Crash>>>(true);
	assertType<IsExact<typeof withAndThen, Outcome<string, NotFound, Crash>>>(
		true,
	);
	assertType<IsExact<typeof withOr, Outcome<number, Denied, Crash>>>(true);
	assertType<IsExact<typeof withOrElse, Outcome<number, Denied, Crash>>>(true);
	assertType<
		IsExact<typeof recovered, Outcome<number, Either<NotFound, string>, never>>
	>(true);

	// When: naming the receiver's types after it, to widen them
	const error = found.andThen<never, NotFound | Denied>(() => {
		return Err(new Denied());
	});
	const payload = found.and<never, NotFound, Crash | Denied>(
		Panicked(new Denied()),
	);
	const value = found.or<never, number | null>(Ok(null));
	const rescue = found.recover<never, number | null>(() => {
		return resultMain.Ok(null);
	});

	// Then: each is what was named
	assertType<IsExact<typeof error, Outcome<never, NotFound | Denied, Crash>>>(
		true,
	);
	assertType<IsExact<typeof payload, Outcome<never, NotFound, Crash | Denied>>>(
		true,
	);
	assertType<IsExact<typeof value, Outcome<number | null, never, Crash>>>(true);
	assertType<
		IsExact<
			typeof rescue,
			Outcome<number | null, Either<NotFound, never>, never>
		>
	>(true);

	// When: naming only the next value where the receiver has no error
	// @ts-expect-error: the unnamed error is the receiver's, never
	const unnamed = (): unknown => Ok(1).and<number>(Err(new NotFound()));

	// Then: it doesn't compile
	assertEquals(typeof unnamed, "function", "it should only be written");
});

Deno.test("main's Outcomes keep their variance, and still fit mini's", () => {
	// Given: a narrow Outcome
	const narrow = Ok<"x", NotFound, Crash>("x");

	// When: using it where a wider one, or mini's, is expected
	const wide: Outcome<string, NotFound | Denied> = narrow;
	const inMini: mini.Outcome<string, NotFound | Denied> = narrow;

	// Then: it fits
	assertEquals(
		[wide.unwrap(), inMini],
		["x", narrow],
		"widening should keep the value",
	);

	// Then: a wider one doesn't fit the narrow type
	// @ts-expect-error: a string isn't "x"
	const _value: Outcome<"x", NotFound, Crash> = Ok<string>("x");
	// @ts-expect-error: an unknown isn't a Crash
	const _payload: Outcome<"x", NotFound, Crash> = wide;

	// When: a subclass overrides a method with its plain signature
	class Plain<out T, out E> extends Outcome<T, E> {
		// @ts-expect-error: an override repeats the method's whole signature
		override or<F>(other: mini.Outcome<T, F>): Outcome<T, F> {
			return super.or<F>(other);
		}
	}

	// Then: it doesn't compile, though it is still an Outcome
	assert(
		new Plain("Ok", 1) instanceof Outcome,
		"the subclass should still be an Outcome",
	);
});

/** A value whose type nothing fixes but its caller; it is never called. */
function make<T>(): T {
	throw new Crash();
}

Deno.test("a fallback supplies the value of a receiver that has none", () => {
	// Given: an Err with no value, and fallbacks of one type and of a union
	/** The value each fallback gives. */
	const FALLBACK: number = 1;

	const err = Err(new NotFound());
	const either = (): NotFound | Denied => new Denied();
	const slow = (): Missing | Timeout => new Timeout();
	const shape = (): Shape => ({ kind: "circle", radius: 1 });
	const primitive = (): string | number | null => null;
	const tuple = (): [number] | [string, string] => [1];

	// When: unwrapping it with each
	const value = err.unwrapOr(FALLBACK);
	const computed = err.unwrapOrElse((error) => error.id.length);
	const one = err.unwrapOr(either());
	const oneLater = err.unwrapOrElse(() => either());
	const oneByName = err.unwrapOrElse(either);
	const classes = err.unwrapOr(slow());
	const classesLater = err.unwrapOrElse(() => slow());
	const drawn = err.unwrapOr(shape());
	const drawnLater = err.unwrapOrElse(() => shape());
	const plain = err.unwrapOr(primitive());
	const plainLater = err.unwrapOrElse(() => primitive());
	const sized = err.unwrapOr(tuple());
	const sizedLater = err.unwrapOrElse(() => tuple());
	const armed = err.unwrapOrElse((e) => (e.id ? new NotFound() : new Denied()));

	// Then: the value is the fallback's, and a union is kept whole
	assertType<IsExact<typeof value, number>>(true);
	assertType<IsExact<typeof computed, number>>(true);
	assertType<IsExact<typeof one, NotFound | Denied>>(true);
	assertType<IsExact<typeof oneLater, NotFound | Denied>>(true);
	assertType<IsExact<typeof oneByName, NotFound | Denied>>(true);
	assertType<IsExact<typeof classes, Missing | Timeout>>(true);
	assertType<IsExact<typeof classesLater, Missing | Timeout>>(true);
	assertType<IsExact<typeof drawn, Shape>>(true);
	assertType<IsExact<typeof drawnLater, Shape>>(true);
	assertType<IsExact<typeof plain, string | number | null>>(true);
	assertType<IsExact<typeof plainLater, string | number | null>>(true);
	assertType<IsExact<typeof sized, [number] | [string, string]>>(true);
	assertType<IsExact<typeof sizedLater, [number] | [string, string]>>(true);
	assertType<IsExact<typeof armed, NotFound | Denied>>(true);

	// Then: a negative control: neither member is dropped
	assertType<IsExact<typeof classes, Missing>>(false);

	assertEquals(
		[value, computed, plain],
		[FALLBACK, 1, null],
		"each should give its fallback",
	);
});

Deno.test("a fallback whose own type nothing fixes is the receiver's, or never", () => {
	// Given: a receiver with no value, and one with a value
	const err = Err("x");
	const missed = miss();

	// When: writing one on each
	const open = () => err.unwrapOr(make());
	const openLater = () => err.unwrapOrElse(() => make());
	const kept = () => missed.unwrapOr(make());
	const keptLater = () => missed.unwrapOrElse(() => make());
	const keptByName = () => missed.unwrapOrElse(make);
	const keptArms = () => twoArms(false).unwrapOrElse(() => make());

	// Then: it is never, so nothing can be read from it, or the receiver's
	assertType<IsExact<typeof open, () => never>>(true);
	assertType<IsExact<typeof openLater, () => never>>(true);
	assertType<IsExact<typeof kept, () => number>>(true);
	assertType<IsExact<typeof keptLater, () => number>>(true);
	assertType<IsExact<typeof keptByName, () => number>>(true);
	assertType<IsExact<typeof keptArms, () => number>>(true);

	// Then: a negative control, since IsExact tells unknown apart
	assertType<IsExact<typeof open, () => unknown>>(false);

	assertEquals(typeof open, "function", "it should only be written");
});

Deno.test("a receiver's value type is kept, whatever the fallback could have inferred", () => {
	// Given: receivers whose types say more than a fallback's literal does
	type Named = { id: number; name?: string };
	type Pair = [number, string];
	const counts: Outcome<Map<string, number>, NotFound> = Err(new NotFound());
	const named: Outcome<Named, NotFound> = Err(new NotFound());
	const mode: Outcome<"on" | "off", NotFound> = Err(new NotFound());
	const shape: Outcome<Shape, NotFound> = Err(new NotFound());
	const pair: Outcome<Pair, NotFound> = Err(new NotFound());
	const record: Outcome<Record<string, number>, NotFound> = Ok({});
	const format: Outcome<(n: number) => string, NotFound> = Ok(String);

	// When: each is given a fallback, by value and by callback
	const emptied = counts.unwrapOr(new Map());
	const emptiedLater = counts.unwrapOrElse(() => new Map());
	const anonymous = named.unwrapOr({ id: 1 });
	const anonymousLater = named.unwrapOrElse((e) => ({ id: e.id.length }));
	const off = mode.unwrapOr("off");
	const offLater = mode.unwrapOrElse(() => "off");
	const offEither = mode.unwrapOrElse((e) => (e.id ? "off" : "on"));
	const circle = shape.unwrapOr({ kind: "circle", radius: 1 });
	const circleLater = shape.unwrapOrElse(() => ({ kind: "circle", radius: 1 }));
	const circleFrom = shape.unwrapOrElse((e) => {
		if (e.id) return { kind: "circle", radius: 1 };
		return { kind: "square", side: 1 };
	});
	const tuple = pair.unwrapOr([1, "a"]);
	const tupleLater = pair.unwrapOrElse((e) => [1, e.id]);
	const empty = record.unwrapOr({});
	const emptyLater = record.unwrapOrElse(() => ({}));
	const fixed = format.unwrapOr((n) => n.toFixed());
	const fixedLater = format.unwrapOrElse(() => (n) => n.toFixed());

	// Then: each result has exactly the receiver's type
	assertType<IsExact<typeof emptied, Map<string, number>>>(true);
	assertType<IsExact<typeof emptiedLater, Map<string, number>>>(true);
	assertType<IsExact<typeof anonymous, Named>>(true);
	assertType<IsExact<typeof anonymousLater, Named>>(true);
	assertType<IsExact<typeof off, "on" | "off">>(true);
	assertType<IsExact<typeof offLater, "on" | "off">>(true);
	assertType<IsExact<typeof offEither, "on" | "off">>(true);
	assertType<IsExact<typeof circle, Shape>>(true);
	assertType<IsExact<typeof circleLater, Shape>>(true);
	assertType<IsExact<typeof circleFrom, Shape>>(true);
	assertType<IsExact<typeof tuple, Pair>>(true);
	assertType<IsExact<typeof tupleLater, Pair>>(true);
	assertType<IsExact<typeof empty, Record<string, number>>>(true);
	assertType<IsExact<typeof emptyLater, Record<string, number>>>(true);
	assertType<IsExact<typeof fixed, (n: number) => string>>(true);
	assertType<IsExact<typeof fixedLater, (n: number) => string>>(true);

	// Then: negative controls, since IsExact tells any, and a widened literal, apart
	assertType<IsExact<typeof emptied, Map<Any, Any>>>(false);
	assertType<IsExact<typeof offLater, string>>(false);

	assertEquals(
		[offLater, circleFrom, tupleLater],
		["off", { kind: "circle", radius: 1 }, [1, "a"]],
		"each should give its fallback",
	);
});

Deno.test("a fallback of another type is rejected, never joined", () => {
	// Given: receivers of one value each
	const mode: Outcome<"on" | "off", NotFound> = Err(new NotFound());
	const shape: Outcome<Shape, NotFound> = Err(new NotFound());
	const pair: Outcome<[number, string], NotFound> = Err(new NotFound());
	const timeout: Outcome<Timeout, NotFound> = Err(new NotFound());
	const text = (): string => "off";
	const anything: unknown = 1;

	// When: writing a fallback that doesn't fit each
	const calls = [
		// @ts-expect-error: a string isn't a number
		(): unknown => miss().unwrapOr("a"),
		// @ts-expect-error: nor is one from a callback
		(): unknown => miss().unwrapOrElse(() => "a"),
		// @ts-expect-error: nor is one arm of a callback's
		(): unknown => miss().unwrapOrElse((e) => (e.id ? 1 : "a")),
		// @ts-expect-error: null isn't a number
		(): unknown => miss().unwrapOr(null),
		// @ts-expect-error: nor is one from a callback
		(): unknown => miss().unwrapOrElse(() => null),
		// @ts-expect-error: undefined isn't a number
		(): unknown => miss().unwrapOr(undefined),
		// @ts-expect-error: an unknown may not be a number
		(): unknown => miss().unwrapOr(anything),
		// @ts-expect-error: a misspelled mode
		(): unknown => mode.unwrapOr("oof"),
		// @ts-expect-error: a misspelled mode from a callback
		(): unknown => mode.unwrapOrElse(() => "oof"),
		// @ts-expect-error: a string may not be a mode
		(): unknown => mode.unwrapOr(text()),
		// @ts-expect-error: nor may one from a callback
		(): unknown => mode.unwrapOrElse(() => text()),
		// @ts-expect-error: a misspelled variant
		(): unknown => shape.unwrapOr({ kind: "circel", radius: 1 }),
		// @ts-expect-error: a misspelled variant from a callback
		(): unknown => shape.unwrapOrElse(() => ({ kind: "circel", radius: 1 })),
		// @ts-expect-error: another variant's field
		(): unknown => shape.unwrapOrElse(() => ({ kind: "circle", side: 1 })),
		// @ts-expect-error: a pair of numbers
		(): unknown => pair.unwrapOr([1, 2]),
		// @ts-expect-error: half a pair
		(): unknown => pair.unwrapOrElse(() => [1]),
		// @ts-expect-error: a Missing has no ms, though a Timeout fits a Missing
		(): unknown => timeout.unwrapOr(new Missing()),
		// @ts-expect-error: nor has one from a callback
		(): unknown => timeout.unwrapOrElse(() => new Missing()),
		// @ts-expect-error: an annotation on the result doesn't widen the receiver
		(): number | null => miss().unwrapOr(null),
		// @ts-expect-error: nor on a callback's
		(): number | null => miss().unwrapOrElse(() => null),
	];

	// Then: none compiles
	assertEquals(calls.length, 20, "each mismatch should only be written");

	// When: a fallback fits a wider receiver, or the receiver's type is named
	const wide: Outcome<Missing, NotFound> = Err(new NotFound());
	const kept = wide.unwrapOr(new Timeout());
	const keptLater = wide.unwrapOrElse(() => new Timeout());
	const nullable = miss().unwrapOr<number | null>(null);
	const nullableLater = miss().unwrapOrElse<number | null>(() => null);

	// Then: the receiver's type is kept, or is what was named
	assertType<IsExact<typeof kept, Missing>>(true);
	assertType<IsExact<typeof keptLater, Missing>>(true);
	assertType<IsExact<typeof nullable, number | null>>(true);
	assertType<IsExact<typeof nullableLater, number | null>>(true);
});

Deno.test("a fallback for a conditional's arms, or a union, shares the value they hold", () => {
	// Given: Outcomes of two arms and of three, and unions of Outcomes
	const two = twoArms(true);
	const three = threeArms("err");
	const drawn = (ok: boolean) => {
		return ok ? Ok<Shape>({ kind: "square", side: 1 }) : Err(new NotFound());
	};
	const error = (): Outcome<number, NotFound> | Outcome<number, Denied> => {
		return Err<number, Denied>(new Denied());
	};
	const value = (): Outcome<string, NotFound> | Outcome<number, NotFound> => {
		return Ok<number, NotFound>(1);
	};

	// When: unwrapping each
	const fromTwo = two.unwrapOr(0);
	const fromTwoLater = two.unwrapOrElse((e) => e.id.length);
	const fromThree = three.unwrapOr(0);
	const fromThreeLater = three.unwrapOrElse((e) => e.id.length);
	const circle = drawn(false).unwrapOr({ kind: "circle", radius: 1 });
	const circleLater = drawn(false).unwrapOrElse((e) => {
		return { kind: "circle", radius: e.id.length };
	});
	const agreed = error().unwrapOr(0);
	const agreedLater = error().unwrapOrElse((e) => ("id" in e ? 0 : 1));

	// Then: the value is the arms'
	assertType<IsExact<typeof fromTwo, number>>(true);
	assertType<IsExact<typeof fromTwoLater, number>>(true);
	assertType<IsExact<typeof fromThree, number>>(true);
	assertType<IsExact<typeof fromThreeLater, number>>(true);
	assertType<IsExact<typeof circle, Shape>>(true);
	assertType<IsExact<typeof circleLater, Shape>>(true);
	assertType<IsExact<typeof agreed, number>>(true);
	assertType<IsExact<typeof agreedLater, number>>(true);

	assertEquals(
		[fromTwo, fromTwoLater, fromThree, fromThreeLater, agreed, agreedLater],
		[2, 2, 0, 1, 0, 1],
		"an Ok arm should give its value, and an Err arm its fallback",
	);

	// When: writing a fallback that misses the value, or a union's that disagree
	const calls = [
		// @ts-expect-error: the Ok arm holds a number
		(): unknown => two.unwrapOr("a"),
		// @ts-expect-error: nor does a callback change it
		(): unknown => three.unwrapOrElse(() => "a"),
		// @ts-expect-error: the value can't be both a string and a number
		(): unknown => value().unwrapOr(0),
		// @ts-expect-error: nor can a callback's
		(): unknown => value().unwrapOrElse(() => 0),
	];

	// Then: none compiles
	assertEquals(calls.length, 4, "each mismatch should only be written");
});

Deno.test("a narrowed Outcome's fallback fits the value it may hold", () => {
	// Given: a drawing in each variant, narrowed by its predicate
	type Drawing = Outcome<Shape, NotFound | Denied>;
	const drawn: Drawing = Ok({ kind: "square", side: 1 });
	const missed: Drawing = Err(new NotFound());
	const bug: Drawing = Panicked(new Crash());

	assert(drawn.isOk(), "the first drawing should be Ok");

	assert(missed.isErr(), "the second drawing should be an Err");

	assert(bug.isPanicked(), "the third drawing should be Panicked");

	// Given: the same, narrowed by the predicates that test the value too
	const circle: Drawing = Ok({ kind: "circle", radius: 2 });
	const either: Drawing = Err(new NotFound());
	const caught: Drawing = Panicked(new Crash());

	assert(
		circle.isOkAnd((shape) => shape.kind === "circle"),
		"the shape should be a circle",
	);

	assert(
		either.isErrAnd((error) => error instanceof NotFound),
		"the error should be a NotFound",
	);

	assert(
		caught.isPanickedAnd((payload) => payload instanceof Crash),
		"the payload should be a Crash",
	);

	// When: unwrapping each, the Panicked ones in functions since they throw
	const fromOk = drawn.unwrapOr({ kind: "circle", radius: 1 });
	const fromOkLater = drawn.unwrapOrElse(() => ({ kind: "circle", radius: 1 }));
	const fromErr = missed.unwrapOr(new Crash());
	const fromErrLater = missed.unwrapOrElse((error) => error);
	const fromPanicked = () => bug.unwrapOr(new Denied());
	const fromPanickedLater = () => bug.unwrapOrElse(() => new Denied());
	const fromCircle = circle.unwrapOr({ kind: "circle", radius: 1 });
	const fromCircleLater = circle.unwrapOrElse(() => {
		return { kind: "circle", radius: 1 };
	});
	const fromEither = either.unwrapOr(new Crash());
	const fromEitherLater = either.unwrapOrElse((error) => error.id);
	const fromCaught = () => caught.unwrapOr(new Denied());
	const fromCaughtLater = () => caught.unwrapOrElse(() => new Denied());

	// Then: an Ok keeps its value's type, and the others take the fallback's
	assertType<IsExact<typeof fromOk, Shape>>(true);
	assertType<IsExact<typeof fromOkLater, Shape>>(true);
	assertType<IsExact<typeof fromErr, Crash>>(true);
	assertType<IsExact<typeof fromErrLater, NotFound | Denied>>(true);
	assertType<IsExact<typeof fromPanicked, () => Denied>>(true);
	assertType<IsExact<typeof fromPanickedLater, () => Denied>>(true);
	assertType<
		IsExact<
			typeof fromCircle,
			{ readonly kind: "circle"; readonly radius: number }
		>
	>(true);
	assertType<IsExact<typeof fromCircleLater, typeof fromCircle>>(true);
	assertType<IsExact<typeof fromEither, Crash>>(true);
	assertType<IsExact<typeof fromEitherLater, string>>(true);
	assertType<IsExact<typeof fromCaught, () => Denied>>(true);
	assertType<IsExact<typeof fromCaughtLater, () => Denied>>(true);

	for (const unwrap of [
		fromPanicked,
		fromPanickedLater,
		fromCaught,
		fromCaughtLater,
	]) {
		assertThrows(
			unwrap,
			Crash,
			undefined,
			"a Panicked should throw its payload, not give the fallback",
		);
	}

	// When: writing a fallback that isn't the Ok's value
	const calls = [
		// @ts-expect-error: a misspelled variant
		(): unknown => drawn.unwrapOr({ kind: "circel", radius: 1 }),
		// @ts-expect-error: a misspelled variant from a callback
		(): unknown => drawn.unwrapOrElse(() => ({ kind: "circel", radius: 1 })),
		// @ts-expect-error: a square isn't a circle
		(): unknown => circle.unwrapOr({ kind: "square", side: 1 }),
	];

	// Then: none compiles
	assertEquals(calls.length, 3, "each mismatch should only be written");
});

Deno.test("an any fallback doesn't change the receiver's value type", () => {
	// Given: a value typed any
	const anything: Any = 5;

	// When: it is a fallback, and a receiver's value
	const kept = miss().unwrapOr(anything);
	const keptLater = miss().unwrapOrElse(() => anything);
	const open = Err("x").unwrapOr(anything);
	const fromAny = Ok(anything).unwrapOr(1);

	// Then: it is taken only where the receiver has no type
	assertType<IsExact<typeof kept, number>>(true);
	assertType<IsExact<typeof keptLater, number>>(true);
	assertType<IsExact<typeof open, Any>>(true);
	assertType<IsExact<typeof fromAny, Any>>(true);

	assertEquals([kept, keptLater], [5, 5], "each should give its fallback");
});

Deno.test("code generic over an Outcome's value unwraps to it", () => {
	// Given: helpers generic over the value and the error
	const orValue = <T, E>(outcome: Outcome<T, E>, value: T): T => {
		return outcome.unwrapOr(value);
	};
	const orElse = <T, E>(outcome: Outcome<T, E>, next: (e: E) => T): T => {
		return outcome.unwrapOrElse(next);
	};
	const inferred = <T, E>(outcome: Outcome<T, E>, value: T) => {
		return outcome.unwrapOrElse(() => value);
	};
	const annotated = <T, E>(outcome: Outcome<T, E>, value: T): T => {
		return inferred(outcome, value);
	};
	const opened = <T, E>(outcome: Outcome<never, E>, value: T): T => {
		return outcome.unwrapOr(value);
	};
	const nullable = <T, E>(outcome: Outcome<T | null, E>): T | null => {
		return outcome.unwrapOr(null);
	};

	// When: calling them
	const values = [
		orValue(miss(), 2),
		orElse(miss(), (error) => error.id.length),
		annotated(miss(), 3),
		opened(Err("x"), 4),
	];
	const none = nullable<number, NotFound>(miss());

	// Then: each gives the value
	assertType<IsExact<typeof values, number[]>>(true);
	assertType<IsExact<typeof none, number | null>>(true);

	assertEquals(
		[...values, none],
		[2, 1, 3, 4, null],
		"each should give its fallback",
	);

	// When: writing a fallback that isn't T
	const calls = [
		// @ts-expect-error: null isn't T
		<T, E>(outcome: Outcome<T, E>): unknown => outcome.unwrapOr(null),
		// @ts-expect-error: a number isn't T
		<T, E>(outcome: Outcome<T, E>): unknown => outcome.unwrapOrElse(() => 1),
		// @ts-expect-error: U isn't T
		<T, U, E>(outcome: Outcome<T, E>, u: U): unknown => outcome.unwrapOr(u),
	];

	// Then: none compiles
	assertEquals(calls.length, 3, "each mismatch should only be written");
});

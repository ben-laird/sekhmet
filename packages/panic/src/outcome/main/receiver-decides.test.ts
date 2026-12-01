/**
 * What main `Outcome`'s methods accept where their receiver and their
 * argument both have a type, and the exact type they return: the receiver's
 * value, error or payload is kept, and the argument supplies it only where
 * the receiver's is `never`. So an argument never widens the receiver's types.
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

/** Whether two types are the same one, unsettled generic types included. */
type IsSame<A, B> =
	(<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2
		? true
		: false;
// {}

/** The value's type of an Outcome. */
type ValueOf<O> = O extends Outcome<infer T, unknown> ? T : never;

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

/** A handler's Result whose value nothing fixes but its caller. */
function recoverAs<T>(error: string): resultMain.Result<T, string> {
	return resultMain.Err<T, string>(error);
}

Deno.test("a step supplies the type of a receiver that has none", () => {
	// Given: an Ok with no error or payload, and an Err with no value
	const ok = Ok(1);
	const err = Err("x");

	// When: each is followed or recovered by a step that has one
	const failed = ok.andThen(() => Err(new NotFound()));
	const failedBy = ok.and(Err(new NotFound()));
	const crashed = ok.andThen(() => Panicked(new Crash()));
	const crashedBy = ok.and(Panicked(new Crash()));
	const refused = err.orElse(() => Panicked(new Crash()));
	const refusedBy = err.or(Panicked(new Crash()));
	const recovered = err.orElse(() => Ok(1));
	const recoveredBy = err.or(Ok(1));
	const rescued = Panicked(new Crash()).recover(() => resultMain.Ok(1));

	// Then: the step decides the type the receiver leaves open
	assertType<IsExact<typeof failed, Outcome<never, NotFound, never>>>(true);
	assertType<IsExact<typeof failedBy, Outcome<never, NotFound, never>>>(true);
	assertType<IsExact<typeof crashed, Outcome<never, never, Crash>>>(true);
	assertType<IsExact<typeof crashedBy, Outcome<never, never, Crash>>>(true);
	assertType<IsExact<typeof refused, Outcome<never, never, Crash>>>(true);
	assertType<IsExact<typeof refusedBy, Outcome<never, never, Crash>>>(true);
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
	const rescued = Panicked(new Crash()).recover((payload) => {
		return recoverAs(payload.message);
	});

	// Then: they can't fail, panic or hold a value, unless an arm says so
	assertType<IsExact<typeof parsed, Outcome<number, never, never>>>(true);
	assertType<IsExact<typeof parsedBy, Outcome<string, never, never>>>(true);
	assertType<IsExact<typeof branching, Outcome<number, NotFound, never>>>(true);
	assertType<IsExact<typeof refused, Outcome<never, string, never>>>(true);
	assertType<IsExact<typeof refusedBy, Outcome<never, string, never>>>(true);
	assertType<
		IsExact<typeof rescued, Outcome<never, Either<never, string>, never>>
	>(true);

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
	const keptRescue = find().recover((payload) => recoverAs(payload.message));

	// Then: they are kept
	assertType<IsExact<typeof kept, Outcome<number, NotFound, Crash>>>(true);
	assertType<IsExact<typeof keptByName, Outcome<number, NotFound, Crash>>>(
		true,
	);
	assertType<IsExact<typeof keptArms, Outcome<number, NotFound, never>>>(true);
	assertType<IsExact<typeof keptRefusal, Outcome<number, NotFound, Crash>>>(
		true,
	);
	assertType<
		IsExact<typeof keptRescue, Outcome<number, Either<NotFound, string>, never>>
	>(true);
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
		// @ts-expect-error: nor as a fallback's payload
		(): unknown => timeout.or(Panicked(new Missing())),
		// @ts-expect-error: nor as one from a fallback's callback
		(): unknown => timeout.orElse(() => Panicked(new Missing())),
		// @ts-expect-error: nor as a value
		(): unknown => timeout.or(Ok(new Missing())),
		// @ts-expect-error: nor as a value from a callback
		(): unknown => timeout.orElse(() => Ok(new Missing())),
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
	assertEquals(calls.length, 33, "each mismatch should only be written");

	// When: a step fits a wider receiver
	const wide: Outcome<Missing, Missing, Missing> = Err(new Missing());
	const wider = wide.andThen(() => Err(new Timeout()));
	const widerValue = wide.or(Ok(new Timeout()));
	const widerRescue = wide.recover(() => resultMain.Ok(new Timeout()));
	const widerPayload = wide.and(Panicked(new Timeout()));
	const widerPayloadLater = wide.andThen(() => Panicked(new Timeout()));
	const refusal = wide.or(Panicked(new Timeout()));
	const refusalLater = wide.orElse(() => Panicked(new Timeout()));

	// Then: it is accepted, and the receiver's type kept
	assertType<IsExact<typeof wider, Outcome<never, Missing, Missing>>>(true);
	assertType<IsExact<typeof widerPayload, Outcome<never, Missing, Missing>>>(
		true,
	);
	assertType<
		IsExact<typeof widerPayloadLater, Outcome<never, Missing, Missing>>
	>(true);
	assertType<IsExact<typeof refusal, Outcome<Missing, never, Missing>>>(true);
	assertType<IsExact<typeof refusalLater, Outcome<Missing, never, Missing>>>(
		true,
	);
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

Deno.test("a union whose arms disagree rejects a step that fits each of them", () => {
	// Given: unions whose arms differ in the error, the value or the payload,
	// and steps with none of their own
	type ByError = Outcome<number, NotFound> | Outcome<number, Denied>;
	type ByValue = Outcome<number[], string> | Outcome<string[], string>;
	type ByPayload =
		| Outcome<number, string, Crash>
		| Outcome<number, string, Denied>;
	// {}
	const error = (): ByError => Ok<number, NotFound>(1);
	const value = (): ByValue => Err<number[], string>("x");
	const payload = (): ByPayload => Err<number, string>("x");
	const stop = (): never => {
		throw new Crash();
	};
	const safe = Ok<string, never, never>("a");

	// When: writing such a step, whose result would be an Outcome of each arm's
	const calls = [
		// @ts-expect-error: the error can't be both NotFound and Denied
		(): unknown => error().andThen(stop),
		// @ts-expect-error: though the step has no error
		(): unknown => error().andThen(() => safe),
		// @ts-expect-error: nor does naming its value help
		(): unknown => error().and<string>(safe),
		// @ts-expect-error: the value can't be both arrays
		(): unknown => value().orElse(stop),
		// @ts-expect-error: though the empty array fits each
		(): unknown => value().or(Ok([])),
		// @ts-expect-error: nor can a panic's recovery be both
		(): unknown => value().recover(stop),
		// @ts-expect-error: the payload can't be both Crash and Denied
		(): unknown => payload().andThen(stop),
	];

	// Then: none compiles
	assertEquals(calls.length, 7, "each mismatch should only be written");

	// When: an annotation gives the receiver one type
	const widened: Outcome<number, NotFound | Denied> = error();
	const stopped = (): unknown => widened.andThen(stop);

	// Then: the step fits it
	assertThrows(stopped, Crash, undefined, "the step should throw");
});

Deno.test("a union whose one arm fits the other takes the wider one's type", () => {
	// Given: a union of Outcomes where a Timeout fits a Missing
	type ByError = Outcome<number, Timeout> | Outcome<number, Missing>;
	type ByValue = Outcome<Timeout, string> | Outcome<Missing, string>;
	const error = (): ByError => Err<number, Timeout>(new Timeout());
	const value = (): ByValue => Ok<Timeout, string>(new Timeout());

	// When: a step fits either arm, or only the wider one
	const chained = error().andThen(() => Err(new Timeout()));
	const wider = error().andThen(() => Err(new Missing()));
	const kept = value().or(Ok(new Timeout()));

	// Then: the result has the wider type, where each arm's was kept before
	assertType<IsExact<typeof chained, Outcome<never, Missing>>>(true);
	assertType<IsExact<typeof wider, Outcome<never, Missing>>>(true);
	assertType<IsExact<typeof kept, Outcome<Missing, never>>>(true);

	assertEquals(
		kept.unwrap().message,
		"",
		"the Ok should keep its value, whatever its type",
	);
});

Deno.test("a generic step passed by name decides an open type by its own parameter", () => {
	// Given: a boundary's Outcome, open in its error, and generic steps
	const caught: Outcome<number, never> = Ok(1);
	const failing = <T, E extends Error>(value: T): Outcome<T, E> => {
		return Ok<T, E>(value);
	};

	// When: passing them by name, and calling them in a callback
	const byName = caught.andThen(parse);
	const bounded = caught.andThen(failing);
	const called = caught.andThen((n) => parse(n));

	// Then: by name the type is unknown, or the step's constraint
	assertType<IsExact<typeof byName, Outcome<number, unknown>>>(true);
	assertType<IsExact<typeof bounded, Outcome<number, Error>>>(true);
	assertType<IsExact<typeof called, Outcome<number, never>>>(true);

	assertEquals(byName.unwrap(), 1, "the step should run either way");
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

Deno.test("a step that can't fail, panic or hold a value leaves generic code its types", () => {
	// Given: helpers generic over all three types, whose first step is declared
	// to lack one or more of them, and whose second has them all
	/** What the second steps hold. */
	const NEXT = 2;

	const andThenTwice = <T, E, P>(
		outcome: Outcome<T, E, P>,
		keep: (value: T) => Outcome<T, never, never>,
		next: (value: T) => Outcome<T, E, P>,
	): Outcome<T, E, P> => outcome.andThen(keep).andThen(next);
	const andTwice = <T, E, P>(
		outcome: Outcome<T, E, P>,
		kept: Outcome<T, never, never>,
		next: Outcome<T, E, P>,
	): Outcome<T, E, P> => outcome.and(kept).and(next);
	const orElseTwice = <T, E, P>(
		outcome: Outcome<T, E, P>,
		refused: (error: E) => Outcome<never, E, never>,
		next: (error: E) => Outcome<T, E, P>,
	): Outcome<T, E, P> => outcome.orElse(refused).orElse(next);
	const orTwice = <T, E, P>(
		outcome: Outcome<T, E, P>,
		refused: Outcome<never, E, never>,
		next: Outcome<T, E, P>,
	): Outcome<T, E, P> => outcome.or(refused).or(next);
	const recoverThenOr = <T, E, P>(
		outcome: Outcome<T, E, P>,
		refused: (payload: P) => resultMain.Result<never, E>,
		value: T,
	): Outcome<T, never, never> => outcome.recover(refused).or(Ok(value));

	// When: calling them
	const next = (): Outcome<number, NotFound, Crash> => Ok(NEXT);
	const refused = Err<never, NotFound, never>(new NotFound());
	const results = [
		andThenTwice(find(), (n) => Ok(n), next),
		andTwice(find(), Ok(1), next()),
		orElseTwice(miss(), () => refused, next),
		orTwice(miss(), refused, next()),
	];
	const recovered = recoverThenOr(
		crash(),
		() => resultMain.Err(new NotFound()),
		NEXT,
	);

	// Then: each is an Outcome of what its code is generic over
	assertType<IsExact<typeof results, Outcome<number, NotFound, Crash>[]>>(true);
	assertType<IsExact<typeof recovered, Outcome<number, never, never>>>(true);

	assertEquals(
		[...results, recovered].map((outcome) => outcome.unwrap()),
		[NEXT, NEXT, NEXT, NEXT, NEXT],
		"each should run both steps",
	);

	// When: the second step has another type
	const calls = [
		<T, E, P>(o: Outcome<T, E, P>, s: Outcome<T, never, never>): unknown => {
			// @ts-expect-error: a NotFound isn't E
			return o.and(s).andThen(() => Err(new NotFound()));
		},
		<T, E, P>(o: Outcome<T, E, P>, s: Outcome<T, never, never>): unknown => {
			// @ts-expect-error: a Crash isn't P
			return o.and(s).andThen(() => Panicked(new Crash()));
		},
		<T, E, F, P>(
			o: Outcome<T, E, P>,
			s: Outcome<T, never, never>,
			next: Outcome<T, F, P>,
		): unknown => {
			// @ts-expect-error: F isn't E
			return o.and(s).and(next);
		},
		<T, U, E, P>(
			o: Outcome<T, E, P>,
			s: Outcome<never, E, never>,
			next: Outcome<U, E, P>,
		): unknown => {
			// @ts-expect-error: U isn't T
			return o.or(s).or(next);
		},
		<T, E, P>(
			o: Outcome<T, E, P>,
			refused: (payload: P) => resultMain.Result<never, E>,
		): unknown => {
			// @ts-expect-error: null isn't T
			return o.recover(refused).or(Ok(null));
		},
	];

	// Then: none compiles
	assertEquals(calls.length, 5, "each mismatch should only be written");
});

Deno.test("code generic over a union takes the rest of it after a step that has part", () => {
	// Given: helpers whose receiver's value, error or payload is a union, whose
	// first step has part of it and whose second has the rest
	/** What the fallbacks hold. */
	const FALLBACK = 2;

	const failsLater = <T, E, P>(
		outcome: Outcome<T, E | NotFound, P>,
		step: (value: T) => Outcome<T, E, P>,
	): Outcome<never, E | NotFound, P> => {
		return outcome.andThen(step).andThen(() => Err(new NotFound()));
	};
	const failsLaterBy = <T, E, P>(
		outcome: Outcome<T, E | NotFound, P>,
		step: Outcome<T, E, P>,
	): Outcome<never, E | NotFound, P> => {
		return outcome.and(step).and(Err(new NotFound()));
	};
	const panicsLater = <T, E, P>(
		outcome: Outcome<T, E, P | Crash>,
		step: (value: T) => Outcome<T, E, P>,
	): Outcome<never, E, P | Crash> => {
		return outcome.andThen(step).andThen(() => Panicked(new Crash()));
	};
	const panicsLaterBy = <T, E, P>(
		outcome: Outcome<T, E, P | Crash>,
		step: Outcome<T, E, P>,
	): Outcome<T, never, P | Crash> => {
		return outcome.or(step).or(Panicked(new Crash()));
	};
	const orNull = <T, E, P>(
		outcome: Outcome<T | null, E, P>,
		value: T,
	): Outcome<T | null, never, P> => outcome.or(Ok(value)).or(Ok(null));
	const orElseValue = <T, E, P>(
		outcome: Outcome<T | null, E, P>,
		value: T,
	): Outcome<T | null, never, P> => {
		return outcome.orElse(() => Ok(null)).orElse(() => Ok(value));
	};
	const recoverNull = <T, E, P>(
		outcome: Outcome<T | null, E, P>,
		value: T,
	): Outcome<T | null, Either<Either<E, never>, never>, never> => {
		const recovered = outcome.recover(() => resultMain.Ok(value));
		return recovered.recover(() => resultMain.Ok(null));
	};

	// When: calling them
	const failed = [failsLater(find(), find), failsLaterBy(find(), find())];
	const crashed = [panicsLater(find(), find), panicsLaterBy(miss(), miss())];
	const fallbacks = [orNull(miss(), FALLBACK), orElseValue(miss(), FALLBACK)];
	const rescued = recoverNull(crash(), FALLBACK);

	// Then: each runs its steps
	assert(
		failed.every((outcome) => outcome.isErr()),
		"each last step should fail",
	);

	assert(
		crashed.every((outcome) => outcome.isPanicked()),
		"each last step should panic",
	);

	assertEquals(
		[...fallbacks, rescued].map((outcome) => outcome.unwrap()),
		[FALLBACK, null, FALLBACK],
		"the first fallback should decide the value",
	);

	// When: the second step has neither part of the union
	const calls = [
		<T, E, P>(o: Outcome<T, E | NotFound, P>, s: Outcome<T, E, P>): unknown => {
			// @ts-expect-error: a Denied is neither E nor a NotFound
			return o.and(s).andThen(() => Err(new Denied()));
		},
		<T, E, P>(o: Outcome<T, E, P | Crash>, s: Outcome<T, E, P>): unknown => {
			// @ts-expect-error: a Denied is neither P nor a Crash
			return o.and(s).andThen(() => Panicked(new Denied()));
		},
		<T, E, P>(o: Outcome<T | null, E, P>, value: T): unknown => {
			// @ts-expect-error: undefined is neither T nor null
			return o.or(Ok(value)).or(Ok(undefined));
		},
	];

	// Then: none compiles
	assertEquals(calls.length, 3, "each mismatch should only be written");
});

Deno.test("code generic over a union annotates a step that leaves it open, after one step per part", () => {
	// Given: a helper whose first two steps have one part of the error each,
	// and whose last has none, and says so
	const annotated = <T, E, P>(
		outcome: Outcome<T, E | NotFound, P>,
		step: Outcome<T, E, P>,
	): Outcome<number, E | NotFound, P> => {
		const both = outcome.and(step).and(Err(new NotFound()));
		return both.andThen((): Outcome<number, never, never> => Ok(1));
	};

	// When: calling it
	const chained = annotated(find(), find());

	// Then: it keeps the receiver's error and payload
	assertType<IsExact<typeof chained, Outcome<number, NotFound, Crash>>>(true);

	assert(chained.isErr(), "the second step should fail");

	// When: the last step doesn't say so, or an error is narrowed to one part
	const calls = [
		<T, E, P>(o: Outcome<T, E | NotFound, P>, s: Outcome<T, E, P>): unknown => {
			const both = o.and(s).and(Err(new NotFound()));
			// @ts-expect-error: what Ok(1) leaves open isn't settled
			return both.and(Ok(1));
		},
		<T, E, P>(
			o: Outcome<T, E | NotFound, P>,
			s: Outcome<T, E, P>,
		): E | undefined => {
			const error = o.and(s).unwrapErr();
			if (error instanceof NotFound) return undefined;
			// @ts-expect-error: Decided<E | NotFound, E> isn't narrowed to E
			return error;
		},
	];

	// Then: neither compiles
	assertEquals(calls.length, 2, "each mismatch should only be written");
});

Deno.test("in generic code, a step that leaves a type open doesn't grow it", () => {
	// Given: chains of one such step, and of three, in each method
	const andThen = <T, E, P>(outcome: Outcome<T, E, P>): boolean => {
		const one = outcome.andThen((value) => Ok(value));
		const two = one.andThen((value) => Ok(value));
		const three = two.andThen((value) => Ok(value));
		assertType<IsSame<typeof three, typeof one>>(true);

		return three.isOk();
	};
	const and = <T, E, P>(outcome: Outcome<T, E, P>): boolean => {
		const one = outcome.and(Ok(1));
		const three = one.and(Ok(1)).and(Ok(1));
		assertType<IsSame<typeof three, typeof one>>(true);

		return three.isOk();
	};
	const orElse = <T, E, P>(outcome: Outcome<T, E, P>): boolean => {
		const one = outcome.orElse(() => Err("x"));
		const two = one.orElse(() => Err("x"));
		const three = two.orElse(() => Err("x"));
		assertType<IsSame<typeof three, typeof one>>(true);

		return three.isErr();
	};
	const or = <T, E, P>(outcome: Outcome<T, E, P>): boolean => {
		const one = outcome.or(Err("x"));
		const three = one.or(Err("x")).or(Err("x"));
		assertType<IsSame<typeof three, typeof one>>(true);

		return three.isErr();
	};
	const recover = <T, E, P>(outcome: Outcome<T, E, P>): boolean => {
		const one = outcome.recover(() => resultMain.Err("x"));
		const two = one.recover(() => resultMain.Err("x"));

		// Then: the value's type is the same, though the errors nest
		assertType<IsSame<ValueOf<typeof two>, ValueOf<typeof one>>>(true);

		return two.isErr();
	};

	// When: running each
	const ran = [
		andThen(find()),
		and(find()),
		orElse(miss()),
		or(miss()),
		recover(crash()),
	];

	// Then: the chain of three has the type of the one, as the checks above say
	assertEquals(
		ran,
		[true, true, true, true, true],
		"each chain should run its steps",
	);

	// Then: a negative control: a step that has the types does grow it
	const declared = <T, E, P>(outcome: Outcome<T, E, P>): boolean => {
		const one = outcome.and(outcome);
		const two = one.and(outcome);
		// @ts-expect-error: Decided<Decided<E, E>, E> isn't written Decided<E, E>
		assertType<IsSame<typeof two, typeof one>>(true);

		return two.isOk();
	};

	assert(declared(find()), "the control should run its steps");
});

Deno.test("in generic code, open and declared steps give one type, so two results fit one variable", () => {
	// Given: helpers that put the result of a declared step where an open one's was
	type Step<T, E, P> = (value: T) => Outcome<T, E, P>;
	const reassigned = <T, E, P>(
		outcome: Outcome<T, E, P>,
		step: Step<T, E, P>,
	): Outcome<T, E, P> => {
		let chained = outcome.andThen((value) => Ok(value));
		chained = outcome.andThen(step);

		return chained;
	};
	const looped = <T, E, P>(
		outcome: Outcome<T, E, P>,
		steps: readonly Step<T, E, P>[],
	): Outcome<T, E, P> => {
		let chained = outcome.andThen((value) => Ok(value));
		for (const step of steps) chained = chained.andThen(step);

		return chained;
	};
	const branched = <T, E, P>(
		outcome: Outcome<T, E, P>,
		step: Step<T, E, P>,
		twice: boolean,
	): Outcome<T, E, P> => {
		const kept = outcome.andThen((value) => Ok(value));
		const either = twice ? kept.andThen(step) : kept;

		return either.andThen(step);
	};
	const recovered = <T, E, P>(
		outcome: Outcome<T, E, P>,
		fallback: (error: E) => Outcome<T, E, P>,
	): Outcome<T, E, P> => {
		let chained = outcome.orElse((error) => Err(error));
		chained = chained.orElse(fallback);

		return chained;
	};
	const rescued = <T, E, P>(
		outcome: Outcome<T, E, P>,
		refused: (payload: P) => E,
		handler: (payload: P) => resultMain.Result<T, E>,
	): Outcome<T, Either<E, E>, never> => {
		let chained = outcome.recover((payload) => {
			return resultMain.Err(refused(payload));
		});
		chained = outcome.recover(handler);

		return chained;
	};

	// When: calling them
	const increment = (n: number): Outcome<number, NotFound, Crash> => Ok(n + 1);
	const results = [
		reassigned(find(), increment),
		looped(find(), [increment, increment]),
		branched(find(), increment, true),
		recovered(miss(), () => find()),
	];

	// Then: each ran its steps
	assertEquals(
		results.map((outcome) => outcome.unwrap()),
		[2, 3, 3, 1],
		"each result should come from the last step",
	);

	const saved = rescued(
		crash(),
		() => new NotFound(),
		() => resultMain.Ok(1),
	);

	assertEquals(saved.unwrap(), 1, "the handler should rescue the panic");
});

Deno.test("in generic code over a union, an annotation on the chain can reject its last, open step", () => {
	// Given: chains whose steps are open, or have all of the error, then one
	// part of it, and whose last leaves it open
	type Union<T, E> = Outcome<T, E | NotFound>;
	const afterOpen = <T, E>(o: Union<T, E>, part: Outcome<number, E>) => {
		return o.and(Ok(1)).and(part).and(Ok(1));
	};
	const afterWhole = <E>(o: Union<number, E>, part: Outcome<number, E>) => {
		return o.and(o).and(part).and(Ok(1));
	};
	const constant = <T, E>(
		o: Union<T, E>,
		part: Outcome<number, E>,
	): Union<number, E> => {
		const chained = o.and(Ok(1)).and(part).and(Ok(1));

		return chained;
	};
	const annotated = <T, E>(
		o: Union<T, E>,
		part: Outcome<number, E>,
	): Union<number, E> => {
		const last = (): Outcome<number, never, never> => Ok(1);

		return o.and(Ok(1)).and(part).andThen(last);
	};
	const named = <T, E>(
		o: Union<T, E>,
		part: Outcome<number, E>,
	): Union<number, E> => {
		return o.and(Ok(1)).and(part).and<number, E | NotFound>(Ok(1));
	};

	// When: calling them
	const part: Outcome<number, Denied> = Ok(2);
	const union: Outcome<number, Denied | NotFound> = Ok(0);
	const results = [
		afterOpen(union, part),
		afterWhole(union, part),
		constant(union, part),
		annotated(union, part),
		named(union, part),
	];

	// Then: each compiles with no annotation on the chain, or one elsewhere
	assertType<IsExact<typeof results, Outcome<number, Denied | NotFound>[]>>(
		true,
	);

	assertEquals(
		results.map((outcome) => outcome.unwrap()),
		[1, 1, 1, 1, 1],
		"each should hold what the last step does",
	);

	// When: the chain's own result is annotated
	const calls = [
		<T, E>(o: Union<T, E>, s: Outcome<number, E>): Union<number, E> => {
			// @ts-expect-error: the annotation fixes what Ok(1) leaves open
			return o.and(Ok(1)).and(s).and(Ok(1));
		},
		<E>(o: Union<number, E>, s: Outcome<number, E>): Union<number, E> => {
			const both = o.andThen(() => o).andThen(() => s);
			// @ts-expect-error: nor after a step that has all of the error
			return both.andThen(() => Ok(1));
		},
		<T>(
			o: Outcome<T | null, NotFound>,
			value: T,
		): Outcome<T | null, string> => {
			// @ts-expect-error: nor what Err leaves open of the value
			return o.or(Err("x")).or(Ok(value)).or(Err("x"));
		},
		<T>(
			o: Outcome<T | null, NotFound>,
			value: T,
		): Outcome<T | null, string> => {
			const held = o.orElse(() => Err(1)).orElse(() => Ok(value));
			// @ts-expect-error: nor one in a callback
			return held.orElse(() => Err("x"));
		},
		<T, E, P>(o: Outcome<T, E, P | Crash>): Outcome<number, E, P | Crash> => {
			// @ts-expect-error: nor what it leaves open of the payload
			return o.and(Ok(1)).and(Panicked(new Crash())).and(Ok(1));
		},
	];

	// Then: none compiles
	assertEquals(calls.length, 5, "each mismatch should only be written");
});

Deno.test("in generic code over a union, a step with one open arm after one per part is rejected", () => {
	// Given: code whose steps have one part of the error each, then one with
	// an arm that leaves it open
	const calls = [
		<T, E>(
			o: Outcome<T, E | NotFound>,
			part: (value: T) => Outcome<T, E>,
			rest: (value: T) => Outcome<T, NotFound>,
		): unknown => {
			const both = o.andThen(part).andThen(rest);
			// @ts-expect-error: the arm Ok(value) leaves the error open
			return both.andThen((value) => (value ? Ok(value) : part(value)));
		},
		<T, E>(o: Outcome<T | null, E>, part: () => Outcome<T, E>): unknown => {
			const both = o.orElse(part).orElse(() => Ok(null));
			// @ts-expect-error: the arm Err leaves the value open
			return both.orElse((error) => (error ? Err(error) : part()));
		},
	];

	// When: every arm says so
	const closed = <T, E>(
		o: Outcome<T, E | NotFound>,
		part: (value: T) => Outcome<T, E>,
		rest: (value: T) => Outcome<T, NotFound>,
	): Outcome<T, E | NotFound> => {
		const both = o.andThen(part).andThen(rest);

		return both.andThen((value) => (value ? rest(value) : part(value)));
	};
	const result = closed(find(), find, find);

	// Then: it compiles, and the rest don't
	assertEquals(result.unwrap(), 1, "the steps should run");

	assertEquals(calls.length, 2, "each mismatch should only be written");
});

Deno.test("a generic step passed by name doesn't give a generic receiver's types, and a callback does", () => {
	// Given: helpers generic over all three types that call the step in a callback
	const thens = <T, E, P>(o: Outcome<T, E, P>): Outcome<T, E, P> => {
		return o.andThen((value) => parse(value));
	};
	const orElses = <T, E, P>(o: Outcome<T, E, P>): Outcome<T, E, P> => {
		return o.orElse((error) => refuse(error));
	};
	const recovers = <T, E, P>(
		o: Outcome<T, E, P>,
	): Outcome<T, Either<E, string>, never> => {
		return o.recover((payload) => recoverAs(String(payload)));
	};
	const chains = <T, E, P>(
		o: Outcome<T, E, P>,
		log: (error: E) => void,
	): Outcome<T, E, P> => {
		const parsed = o.andThen((value) => parse(value)).inspectErr(log);

		return parsed.andThen((value) => Ok(value)).orElse((error) => Err(error));
	};

	// Given: one that passes it by name, and goes on with a declared step
	const named = <T, E, P>(o: Outcome<T, E, P>, next: Outcome<T, E, P>) => {
		return o.andThen(parse).and(next);
	};

	// When: calling them
	const results = [
		thens(find()),
		orElses(find()),
		chains(find(), () => {}),
		named(find(), find()),
	];

	// Then: each has the receiver's types
	assertType<IsExact<typeof results, Outcome<number, NotFound, Crash>[]>>(true);

	assertEquals(
		results.map((outcome) => outcome.unwrap()),
		[1, 1, 1, 1],
		"each step should keep the value",
	);

	assertEquals(recovers(find()).unwrap(), 1, "an Ok should need no recovery");

	// When: the step is passed by name, and the result annotated or used
	const calls = [
		// @ts-expect-error: Decided<E, unknown> isn't E
		<T, E, P>(o: Outcome<T, E, P>): Outcome<T, E, P> => o.andThen(parse),
		// @ts-expect-error: nor is Decided<T, unknown> T
		<T, E, P>(o: Outcome<T, E, P>): Outcome<T, E, P> => o.orElse(refuse),
		<T, E, P extends string>(
			o: Outcome<T, E, P>,
		): Outcome<T, Either<E, string>, never> => {
			// @ts-expect-error: nor as a recovery's value
			return o.recover(recoverAs);
		},
		<T, E, P>(o: Outcome<T, E, P>): unknown => {
			// @ts-expect-error: nor does a constructor fit what it left
			return o.andThen(parse).andThen((value) => Ok(value));
		},
		<T, E, P>(o: Outcome<T, E, P>, value: T): unknown => {
			// @ts-expect-error: nor a fallback's
			return o.andThen(parse).or(Ok(value));
		},
		<T, E, P>(o: Outcome<T, E, P>): unknown => {
			// @ts-expect-error: nor after a fallback by name
			return o.orElse(refuse).and(Ok(1));
		},
		<T, E, P>(o: Outcome<T, E, P>, log: (error: E) => void): unknown => {
			// @ts-expect-error: nor does a callback that takes an E
			return o.andThen(parse).inspectErr(log);
		},
	];

	// Then: none compiles
	assertEquals(calls.length, 7, "each mismatch should only be written");
});

Deno.test("in generic code, a step's result isn't narrowed to a type parameter", () => {
	// Given: helpers over a union that annotate a step's result, or ask for null
	const annotated = <E>(
		outcome: Outcome<number, E | NotFound>,
	): Outcome<number, E> => {
		const kept: Outcome<number, E | NotFound> = outcome.andThen((n) => Ok(n));

		return kept.orElse((e) => (e instanceof NotFound ? Ok(1) : Err(e)));
	};
	const nonNull = <T>(
		outcome: Outcome<T | null, NotFound>,
		other: Outcome<T | null, NotFound>,
	): T | undefined => {
		const value = outcome.or(other).unwrap();

		return value === null ? undefined : value;
	};

	// When: calling them
	const missed: Outcome<number, Denied | NotFound> = Err(new NotFound());
	const replaced = annotated(missed);
	const value = nonNull(Err<number | null, NotFound>(new NotFound()), Ok(2));

	// Then: the union is narrowed
	assertType<IsExact<typeof replaced, Outcome<number, Denied>>>(true);

	assertEquals(
		[replaced.unwrap(), value],
		[1, 2],
		"each should take the other branch",
	);

	// When: a step's result is narrowed as it is
	const calls = [
		<T extends object>(
			o: Outcome<T | string, NotFound>,
			other: Outcome<T | string, NotFound>,
		): T | undefined => {
			const held = o.or(other).unwrap();
			if (typeof held === "string") return undefined;
			// @ts-expect-error: typeof doesn't leave T
			return held;
		},
		<T extends object>(
			o: Outcome<T | T[], NotFound>,
			other: Outcome<T | T[], NotFound>,
		): T[] => {
			const held = o.or(other).unwrap();
			// @ts-expect-error: Array.isArray doesn't leave T
			return Array.isArray(held) ? held : [held];
		},
		<E>(o: Outcome<number, E | NotFound>): E | undefined => {
			const error = o.andThen((n) => Ok(n)).unwrapErr();
			if (error instanceof NotFound) return undefined;
			// @ts-expect-error: instanceof doesn't leave E
			return error;
		},
		<E>(o: Outcome<number, E | NotFound>): Outcome<number, E> => {
			const kept = o.andThen((n) => Ok(n));
			// @ts-expect-error: nor does it in a callback
			return kept.orElse((e) => (e instanceof NotFound ? Ok(1) : Err(e)));
		},
		<E>(o: Outcome<number, E | NotFound>): unknown => {
			const kept = o.andThen((n) => Ok(n));
			return kept.mapErr((error): E | undefined => {
				if (error instanceof NotFound) return undefined;
				// @ts-expect-error: nor in mapErr's
				return error;
			});
		},
		<E>(o: Outcome<number, E | NotFound>, is: (e: E) => boolean): boolean => {
			const kept = o.andThen((n) => Ok(n));
			return kept.isErrAnd((error) => {
				if (error instanceof NotFound) return true;
				// @ts-expect-error: nor in isErrAnd's
				return is(error);
			});
		},
		async <T>(o: Outcome<T, NotFound>, other: T): Promise<Awaited<T>> => {
			// @ts-expect-error: nor is an awaited one an Awaited<T>
			return await o.or(Ok(other)).unwrap();
		},
	];

	// Then: none compiles
	assertEquals(calls.length, 7, "each mismatch should only be written");
});

Deno.test("a method needs the whole Outcome, not a part of one", () => {
	// Given: parts of an Outcome that have a method and what it reads
	type Found = Outcome<number, NotFound, Crash>;
	type Read = "ok" | "err" | "panicked";
	const part = (found: Found): Pick<Found, "and" | "andThen" | Read> => found;
	const fallbacks = (found: Found): Pick<Found, "or" | "orElse" | Read> => {
		return found;
	};
	const rescue = (found: Found): Pick<Found, "recover" | Read> => found;
	const most = (found: Found): Omit<Found, "map"> => found;
	const some = (found: Found): Partial<Found> => found;

	// When: calling each method on one, or off its receiver
	const calls = [
		// @ts-expect-error: a Pick isn't an Outcome
		(): unknown => part(find()).and(Ok("a")),
		// @ts-expect-error: nor with a callback
		(): unknown => part(find()).andThen((n) => Ok(n)),
		// @ts-expect-error: nor for a fallback
		(): unknown => fallbacks(find()).or(Ok(1)),
		// @ts-expect-error: nor for a fallback's callback
		(): unknown => fallbacks(find()).orElse(() => Ok(1)),
		// @ts-expect-error: nor for a panic's recovery
		(): unknown => rescue(find()).recover(() => resultMain.Ok(1)),
		// @ts-expect-error: nor is an Omit one
		(): unknown => most(find()).or(Ok(1)),
		// @ts-expect-error: nor a Partial
		(): unknown => some(find()).or?.(Ok(1)),
		(): unknown => {
			const { or } = find();
			// @ts-expect-error: nor is there a receiver once it's pulled off
			return or(Ok(1));
		},
		(): unknown => {
			const { recover } = find();
			// @ts-expect-error: nor for a recovery
			return recover(() => resultMain.Ok(1));
		},
	];

	// Then: none compiles, though the Outcome itself would do
	assertEquals(calls.length, 9, "each mismatch should only be written");

	assertEquals(find().or(Ok(2)).unwrap(), 1, "the whole one should keep 1");
});

Deno.test("KNOWN BUG (#285), not a promise: in generic code, a wrong step after a right one compiles", () => {
	// Given: helpers that chain a right step, then one of another type
	// parameter, on one value. Each should be an error. When #285 is fixed, it
	// is, and this test stops compiling: delete it, and what decision 5 of
	// docs/decisions/panic.md and the concepts say of the bug.
	const wrongAnd = <T, E, F, P>(
		outcome: Outcome<T, E, P>,
		next: Outcome<T, E, P>,
		other: Outcome<T, F, P>,
	) => {
		const kept = outcome.and(Ok(1));
		return [kept.and(next), kept.and(other)] as const;
	};
	const wrongAndThen = <T, E, P, Q>(
		outcome: Outcome<T, E, P>,
		next: Outcome<T, E, P>,
		other: Outcome<T, E, Q>,
	) => {
		const kept = outcome.andThen((value) => Ok(value));
		return [kept.andThen(() => next), kept.andThen(() => other)] as const;
	};
	const wrongOr = <T, U, E, P>(
		outcome: Outcome<T, E, P>,
		next: Outcome<T, E, P>,
		other: Outcome<U, E, P>,
	) => {
		const kept = outcome.or(Err("x"));
		return [kept.or(next), kept.or(other)] as const;
	};
	const wrongOrElse = <T, U, E, P>(
		outcome: Outcome<T, E, P>,
		next: Outcome<T, E, P>,
		other: Outcome<U, E, P>,
	) => {
		const kept = outcome.orElse((error) => Err(error));
		return [kept.orElse(() => next), kept.orElse(() => other)] as const;
	};
	const wrongRecover = <T, U, E, P>(
		outcome: Outcome<T, E, P>,
		next: resultMain.Result<T, E>,
		other: resultMain.Result<U, E>,
	) => {
		const kept = outcome.orElse((error) => Err(error));
		return [kept.recover(() => next), kept.recover(() => other)] as const;
	};

	// When: the wrong step of each runs
	const missing = Err<number, Denied, Crash>(new Denied());
	const crashing = Panicked<number, NotFound, Denied>(new Denied());
	const text = Ok<string, NotFound, Crash>("a");
	const [, error] = wrongAnd(find(), find(), missing);
	const [, payload] = wrongAndThen(find(), find(), crashing);
	const [, value] = wrongOr(miss(), miss(), text);
	const [, later] = wrongOrElse(miss(), miss(), text);
	const [, rescued] = wrongRecover(
		crash(),
		resultMain.Ok<number, NotFound>(1),
		resultMain.Ok<string, NotFound>("a"),
	);

	// Then: each is typed as the receiver's, and holds the other's
	assertType<IsExact<typeof error, Outcome<number, NotFound, Crash>>>(true);
	assertType<IsExact<typeof payload, Outcome<number, NotFound, Crash>>>(true);
	assertType<IsExact<typeof value, Outcome<number, NotFound, Crash>>>(true);
	assertType<IsExact<typeof later, Outcome<number, NotFound, Crash>>>(true);

	assertEquals<unknown>(
		[error.unwrapErr(), payload.unwrapPanicked()],
		[new Denied(), new Denied()],
		"the error and the payload should be the wrong step's, for now",
	);

	assertEquals<unknown>(
		[value.unwrap(), later.unwrap(), rescued.unwrap()],
		["a", "a", "a"],
		"the value should be the wrong step's, for now",
	);

	// When: the function's result, or the value between, is annotated
	const calls = [
		<T, U, E, P>(
			outcome: Outcome<T, E, P>,
			next: Outcome<T, E, P>,
			other: Outcome<U, E, P>,
		): Outcome<T, E, P> => {
			const kept = outcome.orElse((error) => Err(error));
			kept.orElse(() => next);
			// @ts-expect-error: U isn't T
			return kept.orElse(() => other);
		},
		<T, U, E, P>(
			outcome: Outcome<T, E, P>,
			next: Outcome<T, E, P>,
			other: Outcome<U, E, P>,
		): unknown => {
			const kept: Outcome<T, E, P> = outcome.orElse((error) => Err(error));
			kept.orElse(() => next);
			// @ts-expect-error: U isn't T
			return kept.orElse(() => other);
		},
	];

	// Then: neither compiles
	assertEquals(calls.length, 2, "each mismatch should only be written");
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

	// When: naming only the new type where the receiver leaves another open
	const ok = Ok(1);
	const err = Err("x");
	const bug = Panicked(new Crash());
	const calls = [
		// @ts-expect-error: the unnamed error is the receiver's, never
		(): unknown => ok.and<never>(Err(new NotFound())),
		// @ts-expect-error: so is the unnamed payload
		(): unknown => ok.and<never>(Panicked(new Crash())),
		// @ts-expect-error: so is the error of a callback's
		(): unknown => ok.andThen<never>(() => Err(new NotFound())),
		// @ts-expect-error: so is its payload
		(): unknown => ok.andThen<never>(() => Panicked(new Crash())),
		// @ts-expect-error: the unnamed value is the receiver's, never
		(): unknown => err.or<never>(Ok(1)),
		// @ts-expect-error: so is a fallback's payload
		(): unknown => err.or<never>(Panicked(new Crash())),
		// @ts-expect-error: so is the value of a callback's
		(): unknown => err.orElse<never>(() => Ok(1)),
		// @ts-expect-error: so is its payload
		(): unknown => err.orElse<never>(() => Panicked(new Crash())),
		// @ts-expect-error: so is a recovery's value
		(): unknown => bug.recover<never>(() => resultMain.Ok(1)),
	];

	// Then: none compiles
	assertEquals(calls.length, 9, "each mismatch should only be written");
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

import * as miniEnum from "@sekhmet/enum/core/mini/core";
import * as miniExit from "@sekhmet/enum/core/mini/exit";
import { Either } from "@sekhmet/enum/either";
import type * as eitherMini from "@sekhmet/enum/either/mini";
import { Option } from "@sekhmet/enum/option";
import * as optionMini from "@sekhmet/enum/option/mini";
import * as resultMain from "@sekhmet/enum/result";
import { Result } from "@sekhmet/enum/result";
import * as resultMini from "@sekhmet/enum/result/mini";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Panic } from "@/src/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { Err, fromResult, Ok, Outcome, Panicked } from "./mod.ts";

Deno.test("Outcome methods chain on main constructors", () => {
	// Given: a main Ok and a main Panicked
	/** The value the Ok starts with. */
	const VALUE = 2;

	/** The factor the chain multiplies by, before adding one. */
	const FACTOR = 10;

	/** The panic's payload, which passes through the chain untouched. */
	const PAYLOAD = "boom";

	const ok: Outcome<number, string> = Ok(VALUE);
	const bug: Outcome<number, string> = Panicked(PAYLOAD);

	// When: chaining the ordinary combinators on both
	const chained = ok
		.map((n) => n * FACTOR)
		.mapErr((e) => e.length)
		.andThen((n) => Ok<number, number>(n + 1));
	// {}
	const passed = bug
		.map((n) => n * FACTOR)
		.mapErr((e) => e.length)
		.andThen((n) => Ok<number, number>(n + 1));
	// {}

	// Then: each step returns a main Outcome, and the panic passed through untouched
	assertInstanceOf(
		chained,
		Outcome,
		"each combinator should return a main Outcome",
	);
	assertType<IsExact<typeof chained, Outcome<number, number, unknown>>>(true);

	assertEquals(
		chained.unwrap(),
		VALUE * FACTOR + 1,
		"the Ok should run through every step of the chain",
	);

	assertEquals(
		passed.isPanicked(),
		true,
		"a Panicked should still be Panicked after the chain",
	);

	assertEquals(
		passed.unwrapPanicked(),
		PAYLOAD,
		"the chain should pass the panic's payload through untouched",
	);
});

Deno.test("main Outcome is an instance of mini Outcome and mini Enum", () => {
	// Given: a main Err
	const outcome = Err("e");

	// When: checking it against the mini classes
	const classes = [
		outcome instanceof Outcome,
		outcome instanceof mini.Outcome,
		outcome instanceof miniEnum.Enum,
	];

	// Then: it is all of them, so mini functions accept it
	assertEquals(
		classes,
		[true, true, true],
		"a main Outcome should be a main Outcome, a mini Outcome and a mini Enum",
	);

	assertEquals(
		mini.isErr(outcome),
		true,
		"a mini function should accept a main Outcome",
	);
});

Deno.test("fromMini() views a mini Outcome as a main one", () => {
	// Given: a mini Panicked
	/** The mini Panicked's payload. */
	const PAYLOAD = "p";

	const outcome = mini.Panicked<number, string>(PAYLOAD);

	// When: converting it to main
	const subject = Outcome.fromMini(outcome);

	// Then: it is a main Outcome holding the same payload
	assertInstanceOf(subject, Outcome, "fromMini() should give a main Outcome");

	assertEquals(
		subject.panicked().unwrap(),
		PAYLOAD,
		"the main Outcome should hold the mini one's payload",
	);
});

Deno.test("Outcome.ok, err and panicked return main Options", () => {
	// Given: a main Ok
	/** The Ok's value. */
	const VALUE = 1;

	const outcome: Outcome<number, string> = Ok(VALUE);

	// When: converting each channel
	const channels = [outcome.ok(), outcome.err(), outcome.panicked()];

	// Then: each is a main Option
	for (const channel of channels) {
		assertInstanceOf(
			channel,
			Option,
			"every channel conversion should return a main Option",
		);
	}

	assertEquals(
		outcome.ok().unwrap(),
		VALUE,
		"ok() of an Ok should hold its value",
	);
});

Deno.test("Outcome.isPanickedAnd narrows a main Outcome's payload", () => {
	// Given: a main Outcome holding a Panic, typed unknown
	/** The message of the Panic the Outcome holds. */
	const MESSAGE = "bad state";

	const outcome: Outcome<number, string> = Panicked(
		new Panic({ message: MESSAGE, cause: null }),
	);

	// When: guarding with a Panic type guard
	assert(
		outcome.isPanickedAnd((p): p is Panic<unknown> => p instanceof Panic),
		"isPanickedAnd() should hold for a payload that passes the guard",
	);

	// Then: the payload is a Panic, and the value is still a main Outcome
	const payload = miniExit.union(outcome);
	assertType<IsExact<typeof payload, Panic<unknown>>>(true);

	assertEquals(
		payload.message,
		MESSAGE,
		"the narrowed payload should read as a Panic",
	);

	assertInstanceOf(
		outcome,
		Outcome,
		"the narrowed value should still be a main Outcome",
	);
});

Deno.test("Outcome.recover returns a main Outcome that intoResult converts", () => {
	// Given: a main panic
	const bug: Outcome<number, string> = Panicked("boom");

	// When: recovering it, then converting to a Result
	const recovered = bug.recover((p) => resultMini.Err(`bug: ${String(p)}`));
	const result = recovered.intoResult();

	// Then: both are main values, the error is a main Either, and no panic is left
	assertInstanceOf(
		recovered,
		Outcome,
		"recover() should return a main Outcome",
	);
	assertType<
		IsExact<typeof recovered, Outcome<number, Either<string, string>, never>>
	>(true);

	assertInstanceOf(result, Result, "intoResult() should return a main Result");
	const error = result.unwrapErr();

	assertInstanceOf(
		error,
		Either,
		"the recovered error should be a main Either",
	);

	assertEquals(
		error.unwrapRight(),
		"bug: boom",
		"the handler's error should be on the Right",
	);
});

Deno.test("Outcome.intoResult exists only for an Outcome with no panic channel", () => {
	// Given: an Outcome that may hold a panic
	const outcome: Outcome<number, string> = Ok(1);

	// When: calling intoResult on it
	// @ts-expect-error: intoResult's this is an Outcome<T, E, never>
	const misuse = (): unknown => outcome.intoResult();

	// Then: the call doesn't compile
	assertEquals(
		typeof misuse,
		"function",
		"the misuse should exist only to be rejected by the type checker",
	);
});

Deno.test("Outcome.panicResult exists only for an Outcome with no error channel", () => {
	// Given: a boundary-shaped Outcome, and one with an error channel
	/** The boundary's payload. */
	const PAYLOAD = "p";

	const caught: Outcome<number, never> = Panicked(PAYLOAD);
	const outcome: Outcome<number, string> = Ok(1);

	// When: converting both
	const result = caught.panicResult();
	// @ts-expect-error: panicResult's this is an Outcome<T, never, P>
	const misuse = (): unknown => outcome.panicResult();

	// Then: the first is a main Result of the payload; the misuse doesn't compile
	assertInstanceOf(result, Result, "panicResult() should return a main Result");

	assertEquals(
		result.unwrapErr(),
		PAYLOAD,
		"the payload should become the Result's error",
	);

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should exist only to be rejected by the type checker",
	);
});

Deno.test("Outcome.intoNested returns a main Result of a main Result", () => {
	// Given: a main Err
	/** The Err's error. */
	const ERROR = "e";

	const outcome: Outcome<number, string> = Err(ERROR);

	// When: nesting it
	const nested = outcome.intoNested();

	// Then: both layers are main Results
	assertInstanceOf(
		nested,
		Result,
		"intoNested()'s outer layer should be a main Result",
	);

	assertInstanceOf(
		nested.unwrap(),
		Result,
		"intoNested()'s inner layer should be a main Result",
	);

	assertEquals(
		nested.unwrap().unwrapErr(),
		ERROR,
		"the Err's error should be inside the inner Result",
	);
});

Deno.test("Outcome.fromCaught returns a main Outcome of the inner Result", () => {
	// Given: a main Outcome a boundary caught around a Result that failed
	/** The inner Result's error. */
	const ERROR = "expected";

	const caught: Outcome<resultMini.Result<number, string>, never> = Ok(
		resultMini.Err(ERROR),
	);

	// When: flattening it
	const flat = caught.fromCaught();

	// Then: the inner error is the main Outcome's own Err
	assertInstanceOf(flat, Outcome, "fromCaught() should return a main Outcome");
	assertType<IsExact<typeof flat, Outcome<number, string, unknown>>>(true);

	assertEquals(
		flat.unwrapErr(),
		ERROR,
		"the inner Result's error should become the Outcome's own Err",
	);
});

Deno.test("Outcome.flattenResult returns a main Outcome with a main Either error", () => {
	// Given: a main Outcome of a Result that returned an error
	/** The error the inner Result returned. */
	const RETURNED = "returned";

	const outcome: Outcome<resultMini.Result<number, string>, string> = Ok(
		resultMini.Err(RETURNED),
	);

	// When: flattening it
	const flat = outcome.flattenResult();

	// Then: the error is a main Either telling the layers apart
	assertInstanceOf(
		flat,
		Outcome,
		"flattenResult() should return a main Outcome",
	);
	const error = flat.unwrapErr();

	assertInstanceOf(error, Either, "the error should be a main Either");

	assertEquals(
		error.unwrapLeft(),
		RETURNED,
		"the inner Result's error should be on the Left",
	);
	// @ts-expect-error: flattenResult's this is an Outcome of a Result
	const misuse = (): unknown => Ok<number, string>(1).flattenResult();

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should exist only to be rejected by the type checker",
	);
});

Deno.test("Outcome.flattenEither returns main Eithers on both failure channels", () => {
	// Given: a main Outcome of an inner panic
	const outcome: Outcome<mini.Outcome<number, string>, string> = Ok(
		mini.Panicked("inner"),
	);

	// When: flattening it
	const flat = outcome.flattenEither();

	// Then: the payload is a main Either on the inner side
	assertInstanceOf(
		flat,
		Outcome,
		"flattenEither() should return a main Outcome",
	);
	const payload = flat.unwrapPanicked();

	assertInstanceOf(payload, Either, "the payload should be a main Either");

	assertEquals(
		payload.isLeft(),
		true,
		"the inner layer's payload should be on the Left",
	);
});

Deno.test("Outcome.flatten and transpose return main values", () => {
	// Given: a nested main Outcome, and a main Outcome of an Option
	/** The value inside the nested Outcome. */
	const VALUE = 1;

	const nested: Outcome<mini.Outcome<number, string>, string> = Ok(
		mini.Ok(VALUE),
	);
	const optional: Outcome<optionMini.Option<number>, string> = Ok(
		optionMini.Some(1),
	);

	// When: flattening and transposing
	const flat = nested.flatten();
	const transposed = optional.transpose();

	// Then: each is main
	assertInstanceOf(flat, Outcome, "flatten() should return a main Outcome");

	assertEquals(
		flat.unwrap(),
		VALUE,
		"flatten() should give the inner Outcome's value",
	);

	assertInstanceOf(
		transposed,
		Option,
		"transpose() should return a main Option",
	);

	assertInstanceOf(
		transposed.unwrap(),
		Outcome,
		"the transposed Option should hold a main Outcome",
	);
});

Deno.test("fromResult returns a main Outcome", () => {
	// Given: a mini Result
	/** The Result's value. */
	const VALUE = 1;

	const result = resultMini.Ok<number, string>(VALUE);

	// When: converting it
	const outcome = fromResult(result);

	// Then: it is a main Outcome with no panic channel
	assertInstanceOf(
		outcome,
		Outcome,
		"fromResult() should return a main Outcome",
	);
	assertType<IsExact<typeof outcome, Outcome<number, string, never>>>(true);

	assertEquals(
		outcome.intoResult().unwrap(),
		VALUE,
		"the Outcome should hold the Result's value",
	);
});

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

/** A payload the lookup throws. */
class Crash extends Error {
	/** The exit code it would give */
	readonly code = 1;
}

/** An Outcome in each of its variants, from arms with no annotation. */
function arms({ ok, crash }: { ok: boolean; crash: boolean }) {
	if (ok) return Ok(2);
	return crash ? Panicked(new Crash()) : Err("x");
}

/** A union of Outcomes whose values are unrelated. */
function pickValue():
	| Outcome<string, NotFound, Crash>
	| Outcome<number, NotFound, Crash> {
	return Ok<number, NotFound>(1);
}

/** A union of Outcomes whose errors are unrelated. */
function pickError():
	| Outcome<number, NotFound, Crash>
	| Outcome<number, Denied, Crash> {
	return Err<number, Denied>(new Denied());
}

/** A union of Outcomes whose payloads are unrelated. */
function pickPanic():
	| Outcome<number, NotFound, Crash>
	| Outcome<number, NotFound, Denied> {
	return Panicked<number, NotFound, Crash>(new Crash());
}

Deno.test("Outcome.and and andThen infer the error and the payload from both steps", () => {
	// Given: an Ok that can't fail or panic
	/** The value the next step holds. */
	const NEXT = "next";

	/** The error the next step fails with. */
	const ERROR = "bad";

	const ok = Ok(1);

	// When: following it with a step that can fail, and one that can panic
	const withAnd = ok.and(Err(ERROR));
	const withAndThen = ok.andThen(() => Err(ERROR));
	const eitherWay = ok.andThen((n) => {
		return n > 0 ? Ok(NEXT) : Err(new NotFound());
	});
	const crashed = ok.andThen(() => Panicked(new Crash()));

	// Then: each takes its error and its payload from the next step
	assertType<IsExact<typeof withAnd, Outcome<never, string, never>>>(true);
	assertType<IsExact<typeof withAndThen, Outcome<never, string, never>>>(true);
	assertType<IsExact<typeof eitherWay, Outcome<string, NotFound, never>>>(true);
	assertType<IsExact<typeof crashed, Outcome<never, never, Crash>>>(true);

	assertEquals(
		[withAnd.unwrapErr(), withAndThen.unwrapErr(), eitherWay.unwrap()],
		[ERROR, ERROR, NEXT],
		"each should hold what the next step does",
	);

	// Then: mini infers the same types
	const miniThen = mini.andThen(mini.Ok(1), () => mini.Err(ERROR));
	assertType<IsExact<typeof miniThen, mini.Outcome<never, string, never>>>(
		true,
	);

	// When: following a fallible receiver with a step that can't fail or panic
	const found: Outcome<number, NotFound, Crash> = Ok(1);
	const thenOk = found.andThen((n) => Ok(String(n)));
	const andOk = found.and(Ok(NEXT));

	// Then: the receiver's error and payload stay
	assertType<IsExact<typeof thenOk, Outcome<string, NotFound, Crash>>>(true);
	assertType<IsExact<typeof andOk, Outcome<string, NotFound, Crash>>>(true);

	// When: the receiver's payload is unknown, as a boundary's is
	const caught: Outcome<number, never> = Ok(1);
	const afterCaught = caught.andThen(() => Err(new NotFound()));

	// Then: unknown holds any payload, and the error is the next step's
	assertType<IsExact<typeof afterCaught, Outcome<never, NotFound, unknown>>>(
		true,
	);
});

Deno.test("Outcome.or and orElse infer the value and the payload from the receiver and the fallback together", () => {
	// Given: an Err with no value type of its own, and a fallback
	/** The error the Err holds. */
	const ERROR = "bad";

	/** The value the fallback holds. */
	const FALLBACK = 1;

	const err = Err(ERROR);
	const fallback = Ok(FALLBACK);

	// When: recovering it, and replacing it with a panic
	const withOr = err.or(fallback);
	const withOrElse = err.orElse(() => fallback);
	const crashed = err.or(Panicked(new Crash()));

	// Then: each takes its value and its payload from the fallback
	assertType<IsExact<typeof withOr, Outcome<number, never, never>>>(true);
	assertType<IsExact<typeof withOrElse, Outcome<number, never, never>>>(true);
	assertType<IsExact<typeof crashed, Outcome<never, never, Crash>>>(true);

	assertEquals(
		[withOr.unwrap(), withOrElse.unwrap()],
		[FALLBACK, FALLBACK],
		"each recovery should hold the fallback's value",
	);

	// Then: mini infers the same types
	const miniOr = mini.or(mini.Err(ERROR), mini.Ok(FALLBACK));
	assertType<IsExact<typeof miniOr, mini.Outcome<number, never, never>>>(true);

	// When: the receiver has a value and a payload, and the fallback only an error
	const found: Outcome<number, NotFound, Crash> = Ok(1);
	const renamed = found.orElse((error) => Err(error.id));

	// Then: the receiver's value and payload stay
	assertType<IsExact<typeof renamed, Outcome<number, string, Crash>>>(true);
});

Deno.test("Outcome.recover infers the value from the receiver and the handler together", () => {
	// Given: a Panicked with no value or error type of its own
	/** The value the handler gives. */
	const FALLBACK = 1;

	const bug = Panicked(new Crash());

	// When: recovering it with a value
	const recovered = bug.recover(() => resultMain.Ok(FALLBACK));

	// Then: the value's type is the handler's
	assertType<
		IsExact<typeof recovered, Outcome<number, Either<never, never>, never>>
	>(true);

	assertEquals(
		recovered.unwrap(),
		FALLBACK,
		"the recovered Outcome should hold the handler's value",
	);

	// Then: mini infers the same
	const miniRecovered = mini.recover(mini.Panicked(new Crash()), () => {
		return resultMini.Ok(FALLBACK);
	});
	assertType<
		IsExact<
			typeof miniRecovered,
			mini.Outcome<number, eitherMini.Either<never, never>, never>
		>
	>(true);

	// When: the handler only fails
	const found: Outcome<number, NotFound, Crash> = Ok(1);
	const failed = found.recover((crash) => resultMain.Err(String(crash.code)));

	// Then: the receiver's value stays, and its error is the Left
	assertType<
		IsExact<typeof failed, Outcome<number, Either<NotFound, string>, never>>
	>(true);
});

Deno.test("Outcome's combinators reject two unrelated errors, values or payloads", () => {
	// Given: a lookup that can miss and crash, and steps that differ in one
	const found: Outcome<number, NotFound, Crash> = Ok(1);
	const guarded: Outcome<number, Denied, Crash> = Err(new Denied());
	const named: Outcome<string, NotFound, Crash> = Ok("Ada");
	const denied: Outcome<number, NotFound, Denied> = Panicked(new Denied());

	// When: writing each with a mismatched step
	const misuses = [
		// @ts-expect-error: and's next step must fail with NotFound
		(): unknown => found.and(guarded),
		// @ts-expect-error: and's next step must panic with Crash
		(): unknown => found.and(denied),
		// @ts-expect-error: andThen's next step must fail with NotFound
		(): unknown => found.andThen(() => guarded),
		// @ts-expect-error: andThen's next step must panic with Crash
		(): unknown => found.andThen(() => denied),
		// @ts-expect-error: or's fallback must hold a number
		(): unknown => found.or(named),
		// @ts-expect-error: or's fallback must panic with Crash
		(): unknown => found.or(denied),
		// @ts-expect-error: orElse's fallback must hold a number
		(): unknown => found.orElse(() => named),
		// @ts-expect-error: orElse's fallback must panic with Crash
		(): unknown => found.orElse(() => denied),
		// @ts-expect-error: recover's handler must give a number
		(): unknown => found.recover(() => resultMain.Ok("Ada")),
	];

	// Then: none compiles, rather than widening to a union
	assertEquals(
		misuses.every((misuse) => typeof misuse === "function"),
		true,
		"the mismatches should only be written, never called",
	);
});

Deno.test("Outcome's combinators take their one explicit type argument", () => {
	// Given: a lookup that can miss and crash
	const found: Outcome<number, NotFound, Crash> = Ok(1);

	// When: naming the next value, or the new error
	const withAnd = found.and<string>(Ok("a"));
	const withAndThen = found.andThen<string>((n) => Ok(String(n)));
	const withOr = found.or<Denied>(Err(new Denied()));
	const withOrElse = found.orElse<Denied>(() => Err(new Denied()));
	const recovered = found.recover<string>(() => resultMain.Err("crashed"));

	// Then: the rest default to the receiver's
	assertType<IsExact<typeof withAnd, Outcome<string, NotFound, Crash>>>(true);
	assertType<IsExact<typeof withAndThen, Outcome<string, NotFound, Crash>>>(
		true,
	);
	assertType<IsExact<typeof withOr, Outcome<number, Denied, Crash>>>(true);
	assertType<IsExact<typeof withOrElse, Outcome<number, Denied, Crash>>>(true);
	assertType<
		IsExact<typeof recovered, Outcome<number, Either<NotFound, string>, never>>
	>(true);
});

Deno.test("an Outcome narrowed to Ok chains with no error or payload of its own", () => {
	// Given: a lookup known to be Ok, and a label known to be a string
	const found: Outcome<number, NotFound, Crash> = Ok(1);
	const label: Outcome<number | string, NotFound, Crash> = Ok("a");

	assert(found.isOk(), "the lookup should be Ok");

	assert(
		label.isOkAnd((value) => typeof value === "string"),
		"the label should be a string",
	);

	// When: chaining both
	const withAnd = found.and(Ok<string, Denied>("a"));
	const safe = found.andThen((n) => Ok(String(n)));
	const denied = found.andThen(() => Err(new Denied()));
	const crashed = found.andThen(() => Panicked(new Denied()));
	const withOr = found.or(Err(new Denied()));
	const withOrElse = found.orElse(() => Ok(2));
	const recovered = found.recover(() => resultMain.Ok(2));
	const size = label.andThen((text) => Ok(text.length));
	const renamed = label.and(Err(new Denied()));
	const replaced = label.or(Ok("b"));
	const replacedElse = label.orElse(() => Ok("b"));
	const recoveredLabel = label.recover(() => resultMain.Ok("b"));

	// Then: the next step decides the error and payload, and the value stays
	assertType<IsExact<typeof withAnd, Outcome<string, Denied, never>>>(true);
	assertType<IsExact<typeof safe, Outcome<string, never, never>>>(true);
	assertType<IsExact<typeof denied, Outcome<never, Denied, never>>>(true);
	assertType<IsExact<typeof crashed, Outcome<never, never, Denied>>>(true);
	assertType<IsExact<typeof withOr, Outcome<number, Denied, never>>>(true);
	assertType<IsExact<typeof withOrElse, Outcome<number, never, never>>>(true);
	assertType<
		IsExact<typeof recovered, Outcome<number, Either<never, never>, never>>
	>(true);
	assertType<IsExact<typeof size, Outcome<number, never, never>>>(true);
	assertType<IsExact<typeof renamed, Outcome<never, Denied, never>>>(true);
	assertType<IsExact<typeof replaced, Outcome<string, never, never>>>(true);
	assertType<IsExact<typeof replacedElse, Outcome<string, never, never>>>(true);
	assertType<
		IsExact<typeof recoveredLabel, Outcome<string, Either<never, never>, never>>
	>(true);

	// When: writing a fallback with another value
	const misuses = [
		// @ts-expect-error: or's fallback must hold a number
		(): unknown => found.or(Ok("a")),
		// @ts-expect-error: orElse's fallback must hold a string
		(): unknown => label.orElse(() => Ok(1)),
		// @ts-expect-error: recover's handler must give a string
		(): unknown => label.recover(() => resultMain.Ok(1)),
	];

	// Then: none compiles
	assertEquals(
		misuses.every((misuse) => typeof misuse === "function"),
		true,
		"the mismatches should only be written, never called",
	);
});

Deno.test("an Outcome narrowed to Err recovers with no value or payload of its own", () => {
	// Given: two lookups known to have missed
	const missed: Outcome<number, NotFound, Crash> = Err(new NotFound());
	const either: Outcome<number, NotFound | Denied, Crash> = Err(new NotFound());

	assert(missed.isErr(), "the lookup should be an Err");

	assert(
		either.isErrAnd((error) => error instanceof NotFound),
		"the error should be a NotFound",
	);

	// When: chaining and recovering both
	const withAnd = missed.and(Ok("a"));
	const withAndThen = missed.andThen((n) => Ok(n));
	const crashed = missed.andThen(() => Panicked(new Denied()));
	const withOr = missed.or(Ok("a"));
	const named = missed.orElse((error) => Ok(error.id));
	const recovered = missed.recover(() => resultMain.Ok("a"));
	const kept = either.andThen(() => Err(new NotFound()));
	const keptAnd = either.and(Ok("a"));
	const replaced = either.or(Ok("a"));
	const id = either.orElse((error) => Ok(error.id));
	const recoveredEither = either.recover(() => resultMain.Ok("a"));

	// Then: the next step or the fallback decides the value and payload
	assertType<IsExact<typeof withAnd, Outcome<string, NotFound, never>>>(true);
	assertType<IsExact<typeof withAndThen, Outcome<never, NotFound, never>>>(
		true,
	);
	assertType<IsExact<typeof crashed, Outcome<never, NotFound, Denied>>>(true);
	assertType<IsExact<typeof withOr, Outcome<string, never, never>>>(true);
	assertType<IsExact<typeof named, Outcome<string, never, never>>>(true);
	assertType<
		IsExact<typeof recovered, Outcome<string, Either<NotFound, never>, never>>
	>(true);
	assertType<IsExact<typeof kept, Outcome<never, NotFound, never>>>(true);
	assertType<IsExact<typeof keptAnd, Outcome<string, NotFound, never>>>(true);
	assertType<IsExact<typeof replaced, Outcome<string, never, never>>>(true);
	assertType<IsExact<typeof id, Outcome<string, never, never>>>(true);
	assertType<
		IsExact<
			typeof recoveredEither,
			Outcome<string, Either<NotFound, never>, never>
		>
	>(true);

	// When: writing a next step that fails another way
	const misuses = [
		// @ts-expect-error: and's next step must fail with NotFound
		(): unknown => missed.and(Err(new Denied())),
		// @ts-expect-error: andThen's next step must fail with NotFound
		(): unknown => either.andThen(() => Err(new Denied())),
	];

	// Then: neither compiles, since the error is still the receiver's
	assertEquals(
		misuses.every((misuse) => typeof misuse === "function"),
		true,
		"the mismatches should only be written, never called",
	);
});

Deno.test("an Outcome narrowed to Panicked chains with no value or error of its own", () => {
	// Given: two lookups known to have crashed, one with an unknown payload
	const bug: Outcome<number, NotFound, Crash> = Panicked(new Crash());
	const caught: Outcome<number, NotFound> = Panicked(new Crash());

	assert(bug.isPanicked(), "the lookup should be Panicked");

	assert(
		caught.isPanickedAnd((payload) => payload instanceof Crash),
		"the payload should be a Crash",
	);

	// When: chaining and recovering both
	const withAnd = bug.and(Ok<string, Denied>("a"));
	const withAndThen = bug.andThen(() => Err(new Denied()));
	const withOr = bug.or(Ok("a"));
	const withOrElse = bug.orElse(() => Ok("a"));
	const recovered = bug.recover((crash) => resultMain.Ok(String(crash.code)));
	const denied = caught.andThen(() => Err(new Denied()));
	const deniedAnd = caught.and(Err(new Denied()));
	const replaced = caught.or(Ok("a"));
	const replacedElse = caught.orElse(() => Ok("a"));
	const code = caught.recover((crash) => resultMain.Ok(crash.code));

	// Then: the next step decides the value and error, and the payload stays
	assertType<IsExact<typeof withAnd, Outcome<string, Denied, Crash>>>(true);
	assertType<IsExact<typeof withAndThen, Outcome<never, Denied, Crash>>>(true);
	assertType<IsExact<typeof withOr, Outcome<string, never, Crash>>>(true);
	assertType<IsExact<typeof withOrElse, Outcome<string, never, Crash>>>(true);
	assertType<
		IsExact<typeof recovered, Outcome<string, Either<never, never>, never>>
	>(true);
	assertType<IsExact<typeof denied, Outcome<never, Denied, Crash>>>(true);
	assertType<IsExact<typeof deniedAnd, Outcome<never, Denied, Crash>>>(true);
	assertType<IsExact<typeof replaced, Outcome<string, never, Crash>>>(true);
	assertType<IsExact<typeof replacedElse, Outcome<string, never, Crash>>>(true);
	assertType<
		IsExact<typeof code, Outcome<number, Either<never, never>, never>>
	>(true);

	// When: writing a next step that panics another way
	const misuses = [
		// @ts-expect-error: andThen's next step must panic with Crash
		(): unknown => bug.andThen(() => Panicked(new Denied())),
		// @ts-expect-error: or's fallback must panic with Crash
		(): unknown => caught.or(Panicked(new Denied())),
	];

	// Then: neither compiles, since the payload is still the receiver's
	assertEquals(
		misuses.every((misuse) => typeof misuse === "function"),
		true,
		"the mismatches should only be written, never called",
	);
});

Deno.test("an Outcome from a conditional's arms chains as it does in mini", () => {
	// Given: an Outcome of two arms, and ones of three
	/** The value the Ok arm holds. */
	const VALUE = 2;

	const twoArms = (ok: boolean) => (ok ? Ok(VALUE) : Err("x"));
	const found = arms({ ok: true, crash: false });
	const missed = arms({ ok: false, crash: false });
	const bug = arms({ ok: false, crash: true });

	// When: chaining and recovering the two arms
	const doubled2 = twoArms(true).andThen((n) => Ok(n * 2));
	const replaced2 = twoArms(true).and(Ok("a"));
	const defaulted2 = twoArms(false).or(Ok(0));
	const measured2 = twoArms(false).orElse((error) => Ok(error.length));
	const recovered2 = twoArms(true).recover(() => resultMain.Ok(0));

	// Then: the chain joins what each arm supplies
	assertType<IsExact<typeof doubled2, Outcome<number, string, never>>>(true);
	assertType<IsExact<typeof replaced2, Outcome<string, string, never>>>(true);
	assertType<IsExact<typeof defaulted2, Outcome<number, never, never>>>(true);
	assertType<IsExact<typeof measured2, Outcome<number, never, never>>>(true);
	recovered2 satisfies Outcome<number, Either<string, never>, never>;

	// When: a Panicked is one of the arms
	const doubled = found.andThen((n) => Ok(n * 2));
	const replaced = found.and(Ok("a"));
	const defaulted = missed.or(Ok(0));
	const measured = missed.orElse((error) => Ok(error.length));
	const recovered = bug.recover((crash) => resultMain.Ok(crash.code));

	// Then: its payload joins in too
	assertType<IsExact<typeof doubled, Outcome<number, string, Crash>>>(true);
	assertType<IsExact<typeof replaced, Outcome<string, string, Crash>>>(true);
	assertType<IsExact<typeof defaulted, Outcome<number, never, Crash>>>(true);
	assertType<IsExact<typeof measured, Outcome<number, never, Crash>>>(true);
	recovered satisfies Outcome<number, Either<string, never>, never>;

	assertEquals(
		[doubled.unwrap(), defaulted.unwrap(), measured.unwrap()],
		[VALUE * 2, 0, "x".length],
		"an Ok arm should run the next step, and an Err arm the fallback",
	);

	// Then: mini infers the same
	const miniDoubled = mini.andThen(arms({ ok: true, crash: false }), (n) =>
		mini.Ok(n * 2),
	);
	assertType<IsExact<typeof miniDoubled, mini.Outcome<number, string, Crash>>>(
		true,
	);
});

Deno.test("a union of unrelated Outcomes takes a step that shares only what its arms agree on", () => {
	// Given: unions whose arms disagree on the value, the error or the payload

	// When: chaining and recovering them
	const chained = pickValue().andThen((value) => Ok(value));
	const replaced = pickValue().and(Ok("a"));
	const defaulted = pickError().or(Ok(2));
	const renamed = pickError().orElse((error) => Err(error));
	const recovered = pickPanic().recover(() => resultMain.Ok(2));
	const recoveredError = pickError().recover(() => resultMain.Ok(2));

	// Then: the callback is handed what either arm holds
	assertType<
		IsExact<typeof chained, Outcome<string | number, NotFound, Crash>>
	>(true);
	assertType<IsExact<typeof replaced, Outcome<string, NotFound, Crash>>>(true);
	assertType<IsExact<typeof defaulted, Outcome<number, never, Crash>>>(true);
	assertType<
		IsExact<typeof renamed, Outcome<number, NotFound | Denied, Crash>>
	>(true);
	assertType<
		IsExact<typeof recovered, Outcome<number, Either<NotFound, never>, never>>
	>(true);
	recoveredError satisfies
		| Outcome<number, Either<NotFound, never>, never>
		| Outcome<number, Either<Denied, never>, never>;
	// {}

	// When: writing a step that shares what they disagree on
	const misuses = [
		// @ts-expect-error: and's error can't be both NotFound and Denied
		(): unknown => pickError().and(Ok("a")),
		// @ts-expect-error: and's payload can't be both Crash and Denied
		(): unknown => pickPanic().and(Ok("a")),
		// @ts-expect-error: andThen's error can't be both NotFound and Denied
		(): unknown => pickError().andThen((n) => Ok(n)),
		// @ts-expect-error: andThen's payload can't be both Crash and Denied
		(): unknown => pickPanic().andThen((n) => Ok(n)),
		// @ts-expect-error: or's value can't be both a string and a number
		(): unknown => pickValue().or(Ok("a")),
		// @ts-expect-error: or's payload can't be both Crash and Denied
		(): unknown => pickPanic().or(Ok(2)),
		// @ts-expect-error: orElse's value can't be both a string and a number
		(): unknown => pickValue().orElse(() => Ok("a")),
		// @ts-expect-error: orElse's payload can't be both Crash and Denied
		(): unknown => pickPanic().orElse(() => Ok(2)),
		// @ts-expect-error: recover's value can't be both a string and a number
		(): unknown => pickValue().recover(() => resultMain.Ok("a")),
	];

	// Then: none compiles, and an annotation gives the receiver one type
	const widened: Outcome<number, NotFound | Denied, Crash> = pickError();
	const annotated = widened.andThen((n) => Ok(n));
	assertType<
		IsExact<typeof annotated, Outcome<number, NotFound | Denied, Crash>>
	>(true);

	assertEquals(
		misuses.every((misuse) => typeof misuse === "function"),
		true,
		"the mismatches should only be written, never called",
	);
});

Deno.test("an Outcome's literals and structurally compatible classes join, as in mini", () => {
	// Given: a literal error each, and payloads where Timeout has all Missing has
	class Missing extends Error {}
	class Timeout extends Error {
		readonly ms = 1;
	}
	const first: Outcome<number, "missing", Timeout> = Panicked(new Timeout());
	const second: Outcome<number, "denied", Missing> = Panicked(new Missing());

	// When: sequencing them, in main and in mini
	const joined = first.and(second);
	const miniJoined = mini.and(first, second);

	// Then: the literals make a union, and the wider class wins
	assertType<
		IsExact<typeof joined, Outcome<number, "missing" | "denied", Missing>>
	>(true);
	assertType<
		IsExact<
			typeof miniJoined,
			mini.Outcome<number, "missing" | "denied", Missing>
		>
	>(true);
});

Deno.test("Outcome.unwrapOr and unwrapOrElse infer the value from the receiver and the fallback together", () => {
	// Given: an Err with no value type of its own, and a lookup that missed
	/** The value each fallback gives. */
	const FALLBACK: number = 1;

	const err = Err("bad");
	const missed: Outcome<number, NotFound, Crash> = Err(new NotFound());

	// When: unwrapping each with a fallback, or none
	const value = err.unwrapOr(FALLBACK);
	const computed = err.unwrapOrElse(() => FALLBACK);
	const kept = missed.unwrapOr(FALLBACK);
	const keptElse = missed.unwrapOrElse((error) => error.id.length);
	const nullable = missed.unwrapOr(null);

	// Then: the value's type is what both supply
	assertType<IsExact<typeof value, number>>(true);
	assertType<IsExact<typeof computed, number>>(true);
	assertType<IsExact<typeof kept, number>>(true);
	assertType<IsExact<typeof keptElse, number>>(true);
	assertType<IsExact<typeof nullable, number | null>>(true);

	assertEquals(
		[value, computed, kept, keptElse, nullable],
		[FALLBACK, FALLBACK, FALLBACK, FALLBACK, null],
		"each should give its fallback",
	);

	// When: naming the value
	const wide = missed.unwrapOr<number | string>("none");
	const wideElse = missed.unwrapOrElse<number | string>(() => "none");

	// Then: the fallback may be anything it holds
	assertType<IsExact<typeof wide, number | string>>(true);
	assertType<IsExact<typeof wideElse, number | string>>(true);

	// When: writing a fallback of an unrelated type
	// @ts-expect-error: unwrapOr's fallback must be a number
	const withValue = (): unknown => missed.unwrapOr("none");
	// @ts-expect-error: unwrapOrElse's fallback must give a number
	const withFunction = (): unknown => missed.unwrapOrElse(() => "none");

	// Then: neither compiles, rather than widening to a union
	assertEquals(
		[typeof withValue, typeof withFunction],
		["function", "function"],
		"the mismatches should only be written, never called",
	);
});

Deno.test("a narrowed Outcome's unwrapOr and unwrapOrElse take the value it may hold", () => {
	// Given: a lookup in each variant, narrowed by its predicate
	const found: Outcome<number, NotFound, Crash> = Ok(1);
	const missed: Outcome<number, NotFound, Crash> = Err(new NotFound());
	const bug: Outcome<number, NotFound, Crash> = Panicked(new Crash());

	assert(found.isOk(), "the first lookup should be Ok");

	assert(missed.isErr(), "the second lookup should be an Err");

	assert(bug.isPanicked(), "the third lookup should be Panicked");

	// Given: the same, narrowed by the predicates that test the value too
	const label: Outcome<number | string, NotFound> = Ok("a");
	const either: Outcome<number, NotFound | Denied> = Err(new NotFound());
	const caught: Outcome<number, NotFound> = Panicked(new Crash());

	assert(
		label.isOkAnd((value) => typeof value === "string"),
		"the label should be a string",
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
	const fromOk = found.unwrapOr(2);
	const fromOkElse = found.unwrapOrElse(() => 2);
	const fromErr = missed.unwrapOr(new Denied());
	const fromErrElse = missed.unwrapOrElse((error) => error.id);
	const fromPanicked = () => bug.unwrapOr(new Denied());
	const fromPanickedElse = () => bug.unwrapOrElse(() => new Denied());
	const fromLabel = label.unwrapOr("b");
	const fromLabelElse = label.unwrapOrElse(() => "b");
	const fromEither = either.unwrapOr(new Denied());
	const fromEitherElse = either.unwrapOrElse((error) => error.id);
	const fromCaught = () => caught.unwrapOr(new Denied());
	const fromCaughtElse = () => caught.unwrapOrElse(() => new Denied());

	// Then: an Ok keeps its value's type, and the others take the fallback's
	assertType<IsExact<typeof fromOk, number>>(true);
	assertType<IsExact<typeof fromOkElse, number>>(true);
	assertType<IsExact<typeof fromErr, Denied>>(true);
	assertType<IsExact<typeof fromErrElse, string>>(true);
	assertType<IsExact<typeof fromPanicked, () => Denied>>(true);
	assertType<IsExact<typeof fromPanickedElse, () => Denied>>(true);
	assertType<IsExact<typeof fromLabel, string>>(true);
	assertType<IsExact<typeof fromLabelElse, string>>(true);
	assertType<IsExact<typeof fromEither, Denied>>(true);
	assertType<IsExact<typeof fromEitherElse, string>>(true);
	assertType<IsExact<typeof fromCaught, () => Denied>>(true);
	assertType<IsExact<typeof fromCaughtElse, () => Denied>>(true);

	for (const resume of [
		fromPanicked,
		fromPanickedElse,
		fromCaught,
		fromCaughtElse,
	]) {
		assertThrows(
			resume,
			Crash,
			undefined,
			"a Panicked should throw its payload, not give the fallback",
		);
	}

	// When: writing an unrelated fallback for the Ok ones
	// @ts-expect-error: unwrapOr's fallback must be a number
	const mismatch = (): unknown => found.unwrapOr("none");
	// @ts-expect-error: unwrapOrElse's fallback must give a string
	const mismatchElse = (): unknown => label.unwrapOrElse(() => 1);

	// Then: neither compiles
	assertEquals(
		[typeof mismatch, typeof mismatchElse],
		["function", "function"],
		"the mismatches should only be written, never called",
	);
});

Deno.test("unwrapOr and unwrapOrElse take a conditional's arms, and a union whose values agree", () => {
	// Given: an Outcome of two arms, and ones of three
	/** The value the Ok arm holds. */
	const VALUE = 2;

	const twoArms = (ok: boolean) => (ok ? Ok(VALUE) : Err("x"));
	const found = arms({ ok: true, crash: false });
	const missed = arms({ ok: false, crash: false });

	// When: unwrapping each, and a union of Outcomes
	const two = twoArms(true).unwrapOr(0);
	const twoElse = twoArms(false).unwrapOrElse((error) => error.length);
	const three = found.unwrapOr(0);
	const threeElse = missed.unwrapOrElse((error) => error.length);
	const defaulted = pickError().unwrapOr(0);
	const computed = pickError().unwrapOrElse((error) => {
		return "id" in error ? 0 : 1;
	});

	// Then: the value's type is what the arms hold
	assertType<IsExact<typeof two, number>>(true);
	assertType<IsExact<typeof twoElse, number>>(true);
	assertType<IsExact<typeof three, number>>(true);
	assertType<IsExact<typeof threeElse, number>>(true);
	assertType<IsExact<typeof defaulted, number>>(true);
	assertType<IsExact<typeof computed, number>>(true);

	assertEquals(
		[two, twoElse, three, threeElse, defaulted, computed],
		[VALUE, "x".length, VALUE, "x".length, 0, 1],
		"an Ok arm should give its value, and an Err arm its fallback",
	);

	// When: writing a fallback where the values disagree
	// @ts-expect-error: unwrapOr's value can't be both a string and a number
	const withValue = (): unknown => pickValue().unwrapOr(0);
	// @ts-expect-error: unwrapOrElse's value can't be both a string and a number
	const withFunction = (): unknown => pickValue().unwrapOrElse(() => 0);

	// Then: neither compiles
	assertEquals(
		[typeof withValue, typeof withFunction],
		["function", "function"],
		"the mismatches should only be written, never called",
	);
});

Deno.test("a computed fallback widens a literal unless something names the value, as in mini", () => {
	// Given: lookups of a mode, and of a tagged object
	type Shape =
		| { readonly kind: "point" }
		| { readonly kind: "circle"; readonly radius: number };
	// {}

	const mode: Outcome<"on" | "off", NotFound> = Err(new NotFound());
	const shape: Outcome<Shape, NotFound> = Err(new NotFound());

	// When: computing a literal, in main and in mini
	const widened = mode.unwrapOrElse(() => "off");
	const miniWidened = mini.unwrapOrElse(mode, () => "off");

	// Then: the value is only known to be a string
	assertType<IsExact<typeof widened, string>>(true);
	assertType<IsExact<typeof miniWidened, string>>(true);

	// When: writing a fallback object whose tag widens to a string
	const misuse = (): unknown => {
		// @ts-expect-error: the object's kind is a string, which no Shape has
		return shape.unwrapOrElse((e) => ({ kind: "circle", radius: e.id.length }));
	};

	// Then: it doesn't compile
	assertEquals(
		typeof misuse,
		"function",
		"the mismatch should only be written, never called",
	);

	// When: an annotation or a type argument names the value
	const annotated: Shape = shape.unwrapOrElse((e) => {
		return { kind: "circle", radius: e.id.length };
	});
	const named = mode.unwrapOrElse<"on" | "off">(() => "off");
	const plain = mode.unwrapOr("off");

	// Then: the fallback keeps it, as unwrapOr's plain literal does
	assertType<IsExact<typeof named, "on" | "off">>(true);
	assertType<IsExact<typeof plain, "on" | "off">>(true);

	assertEquals(
		annotated,
		{ kind: "circle", radius: 1 },
		"the annotated fallback should be the circle",
	);
});

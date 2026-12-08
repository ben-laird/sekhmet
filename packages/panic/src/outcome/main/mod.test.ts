import * as miniEnum from "@sekhmet/enum/core/mini/core";
import * as miniExit from "@sekhmet/enum/core/mini/exit";
import { Either } from "@sekhmet/enum/either";
import { Option } from "@sekhmet/enum/option";
import * as optionMini from "@sekhmet/enum/option/mini";
import { Result } from "@sekhmet/enum/result";
import * as resultMini from "@sekhmet/enum/result/mini";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";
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

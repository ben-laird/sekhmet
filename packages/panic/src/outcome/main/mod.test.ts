/**
 * The main `Outcome`: its methods chain on main constructors, and the ones
 * that hand out an enum (`andThenOk`, `recover`, `panicResult` and the
 * rest) hand out main values.
 */

import * as miniEnum from "@sekhmet/enum/core/mini/core";
import * as miniExit from "@sekhmet/enum/core/mini/exit";
import { Either } from "@sekhmet/enum/either";
import { Option } from "@sekhmet/enum/option";
import * as optionMini from "@sekhmet/enum/option/mini";
import * as result from "@sekhmet/enum/result";
import * as resultMini from "@sekhmet/enum/result/mini";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Panic } from "@/src/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { Ok, Outcome, Panicked } from "./mod.ts";

Deno.test("Outcome methods chain on main constructors", () => {
	// Given: a main Ok and a main Panicked
	/** The value the Ok starts with. */
	const VALUE = 2;

	/** The factor the chain multiplies by, before adding one. */
	const FACTOR = 10;

	/** The panic's payload, which passes through the chain untouched. */
	const PAYLOAD = "boom";

	const ok: Outcome<number> = Ok(VALUE);
	const bug: Outcome<number> = Panicked(PAYLOAD);

	// When: chaining the ordinary combinators on both
	const chained = ok
		.map((n) => n * FACTOR)
		.andThen((n) => Ok<number, unknown>(n + 1));
	// {}
	const passed = bug
		.map((n) => n * FACTOR)
		.andThen((n) => Ok<number, unknown>(n + 1));
	// {}

	// Then: each step returns a main Outcome, and the panic passed through untouched
	assertInstanceOf(
		chained,
		Outcome,
		"each combinator should return a main Outcome",
	);
	assertType<IsExact<typeof chained, Outcome<number, unknown>>>(true);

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
	// Given: a main Panicked
	const outcome = Panicked("p");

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
		mini.isPanicked(outcome),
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

Deno.test("Outcome.isPanickedAnd narrows a main Outcome's payload", () => {
	// Given: a main Outcome holding a Panic, typed unknown
	/** The message of the Panic the Outcome holds. */
	const MESSAGE = "bad state";

	const outcome: Outcome<number> = Panicked(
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

Deno.test("Outcome.andThenOk chains fallible steps into a main Outcome of a main Result", () => {
	// Given: a main Outcome of a Result, and a fallible next step
	/** The value the first step returned. */
	const VALUE = 8;

	const first: Outcome<resultMini.Result<number, string>> = Ok(
		result.Ok(VALUE),
	);
	const half = (n: number): mini.Outcome<resultMini.Result<number, string>> => {
		return mini.Ok(resultMini.Ok(n / 2));
	};

	// When: binding the next step onto the first's value
	const subject = first.andThenOk(half);

	// Then: both layers are main, holding the next step's value
	assertInstanceOf(
		subject,
		Outcome,
		"andThenOk() should return a main Outcome",
	);
	assertType<
		IsExact<typeof subject, Outcome<result.Result<number, string>, unknown>>
	>(true);

	assertInstanceOf(
		subject.unwrap(),
		result.Result,
		"the Outcome's value should be a main Result",
	);

	assertEquals(
		subject.unwrap().unwrap(),
		VALUE / 2,
		"the next step should have run on the first step's value",
	);
	// @ts-expect-error: andThenOk's this is an Outcome of a Result
	const misuse = (): unknown => Ok<number, unknown>(1).andThenOk(half);

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should exist only to be rejected by the type checker",
	);
});

Deno.test("Outcome.recover returns the value or the handler's", () => {
	// Given: a main panic of fallible work
	const bug: Outcome<result.Result<number, string>> = Panicked("boom");

	// When: recovering it with a handler that returns the app's error
	const recovered = bug.recover((p) => result.Err(`bug: ${String(p)}`));

	// Then: it is the handler's main Result, with no Outcome left
	assertInstanceOf(
		recovered,
		result.Result,
		"recover() should return the T itself",
	);
	assertType<IsExact<typeof recovered, result.Result<number, string>>>(true);

	assertEquals(
		recovered.unwrapErr(),
		"bug: boom",
		"the handler's error should be what recover() returns",
	);
});

Deno.test("Outcome.intoInner exists only for an Outcome with no panic channel", () => {
	// Given: an Outcome that can't panic, and one that may
	/** The Ok's value. */
	const VALUE = 1;

	const settled = Ok(VALUE);
	const outcome: Outcome<number> = Ok(VALUE);

	// When: taking the value of both
	const value = settled.intoInner();
	// @ts-expect-error: intoInner's this is an Outcome<T, never>
	const misuse = (): unknown => outcome.intoInner();

	// Then: the first gives its value; the misuse doesn't compile
	assertEquals(value, VALUE, "intoInner() should give the Ok's value");

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should exist only to be rejected by the type checker",
	);
});

Deno.test("Outcome.panicResult returns a main Result of the payload", () => {
	// Given: a boundary-shaped Outcome
	/** The boundary's payload. */
	const PAYLOAD = "p";

	const caught: Outcome<number> = Panicked(PAYLOAD);

	// When: converting it
	const asResult = caught.panicResult();

	// Then: it is a main Result whose error is the payload
	assertInstanceOf(
		asResult,
		result.Result,
		"panicResult() should return a main Result",
	);

	assertEquals(
		asResult.unwrapErr(),
		PAYLOAD,
		"the payload should become the Result's error",
	);
});

Deno.test("Outcome.flattenEither returns a main Either payload", () => {
	// Given: a main Outcome of an inner panic
	const outcome: Outcome<mini.Outcome<number>> = Ok(mini.Panicked("inner"));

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

Deno.test("Outcome.flatten, transpose and panicked return main values", () => {
	// Given: a nested main Outcome, and a main Outcome of an Option
	/** The value inside the nested Outcome. */
	const VALUE = 1;

	const nested: Outcome<mini.Outcome<number>> = Ok(mini.Ok(VALUE));
	const optional: Outcome<optionMini.Option<number>> = Ok(optionMini.Some(1));

	// When: flattening, transposing and reading the panic channel
	const flat = nested.flatten();
	const transposed = optional.transpose();
	const payload = flat.panicked();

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

	assertInstanceOf(payload, Option, "panicked() should return a main Option");
});

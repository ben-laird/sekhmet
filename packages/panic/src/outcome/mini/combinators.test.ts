/**
 * How `Outcome`s combine: `iter`, `and` and `andThen` on the `Ok` value,
 * `andThenOk` on fallible work (`Outcome<Result<T, E>>`), and `transpose`,
 * `flatten` and `flattenEither`, each passing `Panicked` through.
 */

import { type Either, Left, Right } from "@sekhmet/enum/either/mini/core";
import * as option from "@sekhmet/enum/option/mini";
import * as result from "@sekhmet/enum/result/mini/core";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as TestSubject from "@/src/outcome/mini/combinators.ts";
import { Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";

/** The value {@linkcode ok} holds. */
const VALUE = 1;

/** The payload {@linkcode bug} holds. */
const PAYLOAD = "p";

/** An Ok of {@linkcode VALUE}. */
const ok: Outcome<number> = Ok(VALUE);

/** A Panicked of {@linkcode PAYLOAD}. */
const bug: Outcome<number> = Panicked(PAYLOAD);

Deno.test("iter() yields Ok's value once and resumes a Panicked", () => {
	// Given: an Ok, and a panic holding an Error
	const thrown = new Error("bug");
	const outcome: Outcome<number> = Panicked(thrown);

	// When: iterating each
	const values = Array.from(TestSubject.iter(ok));
	const resumed = assertThrows(
		() => Array.from(TestSubject.iter(outcome)),
		"iter() should resume a Panicked",
	);

	// Then: Ok yields its value, and the panic's payload is thrown itself
	assertEquals(values, [VALUE], "iter() should yield Ok's value once");

	assertStrictEquals(
		resumed,
		thrown,
		"iter() should throw the payload itself, not yield nothing",
	);
});

Deno.test("and() and andThen() continue from Ok and pass a panic through", () => {
	// Given: an Outcome of each variant, and a next step
	/** The value and() continues with. */
	const OTHER = "other";

	const next = (n: number): Outcome<string> => Ok(`next ${n}`);
	const other: Outcome<string> = Ok(OTHER);

	// When: chaining each
	const thens = [ok, bug].map((o) => TestSubject.andThen(o, next));
	const ands = [ok, bug].map((o) => TestSubject.and(o, other));

	// Then: only Ok continues; Panicked passes through
	assertEquals(
		thens,
		[Ok(`next ${VALUE}`), Panicked(PAYLOAD)],
		"andThen() should run next for Ok and pass a panic through",
	);

	assertEquals(
		ands,
		[Ok(OTHER), Panicked(PAYLOAD)],
		"and() should give other for Ok and pass a panic through",
	);
});

Deno.test("andThenOk() binds the Result inside an Outcome", () => {
	// Given: fallible work's three cases, and a next fallible step
	/** The error the first step returned. */
	const RETURNED = "not found";

	/** The error the next step returns for an odd number. */
	const ODD = "odd";

	/** An even number, which the next step halves. */
	const EVEN = 8;

	/** An odd number, which the next step refuses with {@linkcode ODD}. */
	const ODD_NUMBER = 3;

	/** Half of {@linkcode EVEN}, what the next step returns for it. */
	const HALF = 4;

	type Step = Outcome<result.Result<number, string>>;
	let calls = 0;
	const half = (n: number): Step => {
		calls++;
		return Ok(n % 2 === 0 ? result.Ok(n / 2) : result.Err(ODD));
	};
	const cases: Step[] = [
		Ok(result.Ok(EVEN)),
		Ok(result.Ok(ODD_NUMBER)),
		Ok(result.Err(RETURNED)),
		Panicked(PAYLOAD),
	];

	// When: chaining the next step onto each
	const subject = cases.map((o) => TestSubject.andThenOk(o, half));

	// Then: only Ok(Ok) runs the step; a returned Err and a panic pass through
	assertEquals(
		subject,
		[
			Ok(result.Ok(HALF)),
			Ok(result.Err(ODD)),
			Ok(result.Err(RETURNED)),
			Panicked(PAYLOAD),
		],
		"andThenOk() should run next only for Ok(Ok), passing Ok(Err) and Panicked through",
	);

	assertEquals(calls, 2, "the next step should run only for the two Ok(Ok)s");
	assertType<IsExact<(typeof subject)[number], Step>>(true);
});

Deno.test("transpose() swaps an Outcome of an Option", () => {
	// Given: Outcomes of Options
	/** The value inside the Some. */
	const INNER = 5;

	const some: Outcome<option.Option<number>> = Ok(option.Some(INNER));
	const none: Outcome<option.Option<number>> = Ok(option.None());
	const panicked: Outcome<option.Option<number>> = Panicked(PAYLOAD);

	// When: transposing each
	const fromSome = TestSubject.transpose(some);
	const fromNone = TestSubject.transpose(none);
	const fromPanic = TestSubject.transpose(panicked);

	// Then: Ok(None) is None, and the others are Some of an Outcome
	assertEquals(
		option.unwrap(fromSome),
		Ok(INNER),
		"Ok(Some(x)) should transpose to Some(Ok(x))",
	);

	assert(option.isNone(fromNone), "Ok(None) should transpose to None");

	assertEquals(
		option.unwrap(fromPanic),
		Panicked(PAYLOAD),
		"a Panicked should transpose to Some of the Panicked",
	);
});

Deno.test("flatten() joins layers that share their payload type", () => {
	// Given: nested Outcomes of every shape
	/** The inner layer's payload. */
	const INNER_PAYLOAD = "inner bug";

	/** The outer layer's payload. */
	const OUTER_PAYLOAD = "outer bug";

	const cases: Outcome<Outcome<number>>[] = [
		Ok(Ok(1)),
		Ok(Panicked(INNER_PAYLOAD)),
		Panicked(OUTER_PAYLOAD),
	];

	// When: flattening each
	const subject = cases.map(TestSubject.flatten);

	// Then: the inner Outcome or the outer panic, unchanged
	assertEquals(
		subject,
		[Ok(1), Panicked(INNER_PAYLOAD), Panicked(OUTER_PAYLOAD)],
		"flatten() should give the inner Outcome, or the outer panic unchanged",
	);
});

Deno.test("flattenEither() keeps the two layers' panics apart", () => {
	// Given: nested Outcomes of every shape
	/** The outer layer's payload, a registered symbol so both uses are equal. */
	const OUTER_PAYLOAD = Symbol.for("outer bug");

	const innerBug = new Error("inner bug");
	const cases: Outcome<Outcome<number, Error>, symbol>[] = [
		Ok(Ok(1)),
		Ok(Panicked(innerBug)),
		Panicked(OUTER_PAYLOAD),
	];

	// When: flattening each
	const subject = cases.map(TestSubject.flattenEither);

	// Then: the inner layer's panic is Left and the outer layer's Right
	assertEquals(
		subject,
		[Ok(1), Panicked(Left(innerBug)), Panicked(Right(OUTER_PAYLOAD))],
		"the inner layer's panic should be Left and the outer layer's Right",
	);
	assertType<
		IsExact<(typeof subject)[number], Outcome<number, Either<Error, symbol>>>
	>(true);
});

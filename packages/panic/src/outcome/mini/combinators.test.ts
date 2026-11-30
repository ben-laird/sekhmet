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
import { Err, Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";

/** The value {@linkcode ok} holds. */
const VALUE = 1;

/** The error {@linkcode failed} holds. */
const ERROR = "e";

/** The payload {@linkcode bug} holds. */
const PAYLOAD = "p";

/** An Ok of {@linkcode VALUE}. */
const ok: Outcome<number, string> = Ok(VALUE);

/** An Err of {@linkcode ERROR}. */
const failed: Outcome<number, string> = Err(ERROR);

/** A Panicked of {@linkcode PAYLOAD}. */
const bug: Outcome<number, string> = Panicked(PAYLOAD);

Deno.test("ok() and err() convert Ok and Err to an Option", () => {
	// Given: an Ok and an Err

	// When: converting both channels of each
	const okValue = TestSubject.ok(ok);
	const okError = TestSubject.err(ok);
	const errValue = TestSubject.ok(failed);
	const errError = TestSubject.err(failed);

	// Then: each channel is Some on its own variant, None on the other
	assertEquals(
		option.unwrap(okValue),
		VALUE,
		"ok() of an Ok should be Some of its value",
	);

	assert(option.isNone(okError), "err() of an Ok should be None");

	assert(option.isNone(errValue), "ok() of an Err should be None");

	assertEquals(
		option.unwrap(errError),
		ERROR,
		"err() of an Err should be Some of its error",
	);
});

Deno.test("ok(), err() and iter() resume a Panicked", () => {
	// Given: a panic holding an Error
	const thrown = new Error("bug");
	const outcome: Outcome<number, string> = Panicked(thrown);

	// When: converting it each way
	const resumed = [
		assertThrows(
			() => TestSubject.ok(outcome),
			"ok() should resume a Panicked",
		),
		assertThrows(
			() => TestSubject.err(outcome),
			"err() should resume a Panicked",
		),
		assertThrows(
			() => Array.from(TestSubject.iter(outcome)),
			"iter() should resume a Panicked",
		),
	];

	// Then: each threw the payload itself rather than reading the panic as None
	for (const payload of resumed) {
		assertStrictEquals(
			payload,
			thrown,
			"each conversion should throw the payload itself, not read it as None",
		);
	}
});

Deno.test("iter() yields Ok's value once and nothing for Err", () => {
	// Given: an Ok and an Err

	// When: iterating each
	const subject = [
		Array.from(TestSubject.iter(ok)),
		Array.from(TestSubject.iter(failed)),
	];

	// Then: only Ok yields
	assertEquals(
		subject,
		[[VALUE], []],
		"iter() should yield Ok's value once and nothing for an Err",
	);
});

Deno.test("and() and andThen() continue from Ok and pass the rest through", () => {
	// Given: an Outcome of each variant, and a next step
	/** The value and() continues with. */
	const OTHER = "other";

	const next = (n: number): Outcome<string, string> => Ok(`next ${n}`);
	const other: Outcome<string, string> = Ok(OTHER);

	// When: chaining each
	const thens = [ok, failed, bug].map((o) => TestSubject.andThen(o, next));
	const ands = [ok, failed, bug].map((o) => TestSubject.and(o, other));

	// Then: only Ok continues; Err and Panicked pass through
	assertEquals(
		thens,
		[Ok(`next ${VALUE}`), Err(ERROR), Panicked(PAYLOAD)],
		"andThen() should continue only from Ok",
	);

	assertEquals(
		ands,
		[Ok(OTHER), Err(ERROR), Panicked(PAYLOAD)],
		"and() should continue only from Ok",
	);
});

Deno.test("or() and orElse() replace Err and never a panic", () => {
	// Given: an Outcome of each variant, and a fallback
	/** The value or() falls back to. */
	const FALLBACK = 0;

	let calls = 0;
	const retry = (error: string): Outcome<number, number> => {
		calls++;
		return Ok(error.length);
	};
	const fallback: Outcome<number, number> = Ok(FALLBACK);

	// When: falling back on each
	const elses = [ok, failed, bug].map((o) => TestSubject.orElse(o, retry));
	const ors = [ok, failed, bug].map((o) => TestSubject.or(o, fallback));

	// Then: only Err is replaced; a panic is not an expected error
	assertEquals(
		elses,
		[Ok(VALUE), Ok(ERROR.length), Panicked(PAYLOAD)],
		"orElse() should replace only an Err",
	);

	assertEquals(
		ors,
		[Ok(VALUE), Ok(FALLBACK), Panicked(PAYLOAD)],
		"or() should replace only an Err",
	);

	assertEquals(calls, 1, "the retry should run only for the Err");
});

Deno.test("transpose() swaps an Outcome of an Option", () => {
	// Given: Outcomes of Options
	/** The value inside the Some. */
	const INNER = 5;

	const some: Outcome<option.Option<number>, string> = Ok(option.Some(INNER));
	const none: Outcome<option.Option<number>, string> = Ok(option.None());
	const panicked: Outcome<option.Option<number>, string> = Panicked(PAYLOAD);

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

Deno.test("flatten() joins layers that share their types", () => {
	// Given: nested Outcomes of every shape
	/** The inner layer's error. */
	const INNER_ERROR = "inner";

	/** The inner layer's payload. */
	const INNER_PAYLOAD = "inner bug";

	/** The outer layer's error. */
	const OUTER_ERROR = "outer";

	/** The outer layer's payload. */
	const OUTER_PAYLOAD = "outer bug";

	const cases: Outcome<Outcome<number, string>, string>[] = [
		Ok(Ok(1)),
		Ok(Err(INNER_ERROR)),
		Ok(Panicked(INNER_PAYLOAD)),
		Err(OUTER_ERROR),
		Panicked(OUTER_PAYLOAD),
	];

	// When: flattening each
	const subject = cases.map(TestSubject.flatten);

	// Then: the inner Outcome or the outer failure, unchanged
	assertEquals(
		subject,
		[
			Ok(1),
			Err(INNER_ERROR),
			Panicked(INNER_PAYLOAD),
			Err(OUTER_ERROR),
			Panicked(OUTER_PAYLOAD),
		],
		"flatten() should give the inner Outcome, or the outer failure unchanged",
	);
});

Deno.test("flattenResult() keeps the Result's and the Outcome's errors apart", () => {
	// Given: Outcomes of Results with an error of the same type on each layer
	/** The error the inner Result returns. */
	const RETURNED = "returned";

	/** The outer Outcome's error. */
	const OUTER_ERROR = "outer";

	/** The outer Outcome's payload. */
	const PANIC = "bug";

	const cases: Outcome<result.Result<number, string>, string>[] = [
		Ok(result.Ok(1)),
		Ok(result.Err(RETURNED)),
		Err(OUTER_ERROR),
		Panicked(PANIC),
	];

	// When: flattening each
	const subject = cases.map(TestSubject.flattenResult);

	// Then: the returned error is Left and the outer one Right; a panic passes through
	assertEquals(
		subject,
		[Ok(1), Err(Left(RETURNED)), Err(Right(OUTER_ERROR)), Panicked(PANIC)],
		"the Result's error should be Left, the Outcome's Right, and a panic pass through",
	);
	assertType<
		IsExact<
			(typeof subject)[number],
			Outcome<number, Either<string, string>, unknown>
		>
	>(true);
});

Deno.test("flattenEither() keeps each channel's two sources apart", () => {
	// Given: nested Outcomes of every shape
	/** The inner layer's error. */
	const INNER_ERROR = "inner";

	/** The outer layer's payload, a registered symbol so both uses are equal. */
	const OUTER_PAYLOAD = Symbol.for("outer bug");

	const innerBug = new Error("inner bug");
	const cases: Outcome<Outcome<number, string, Error>, boolean, symbol>[] = [
		Ok(Ok(1)),
		Ok(Err(INNER_ERROR)),
		Ok(Panicked(innerBug)),
		Err(false),
		Panicked(OUTER_PAYLOAD),
	];

	// When: flattening each
	const subject = cases.map(TestSubject.flattenEither);

	// Then: the inner layer's failures are Left and the outer layer's Right
	assertEquals(
		subject,
		[
			Ok(1),
			Err(Left(INNER_ERROR)),
			Panicked(Left(innerBug)),
			Err(Right(false)),
			Panicked(Right(OUTER_PAYLOAD)),
		],
		"the inner layer's failures should be Left and the outer layer's Right",
	);
	assertType<
		IsExact<
			(typeof subject)[number],
			Outcome<number, Either<string, boolean>, Either<Error, symbol>>
		>
	>(true);
});

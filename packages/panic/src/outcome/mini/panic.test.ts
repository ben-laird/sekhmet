import { type Either, intoInner, Left, Right } from "@sekhmet/enum/either/mini";
import * as option from "@sekhmet/enum/option/mini";
import * as result from "@sekhmet/enum/result/mini/core";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Err, Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";
import * as TestSubject from "@/src/outcome/mini/panic.ts";
import { unwrapErr } from "@/src/outcome/mini/unwrap.ts";

/** The value {@linkcode ok} holds. */
const VALUE = 1;

/** The error {@linkcode failed} holds. */
const ERROR = "e";

/** The payload {@linkcode bug} holds. */
const PAYLOAD = 404;

/** An Ok of {@linkcode VALUE}. */
const ok: Outcome<number, string> = Ok(VALUE);

/** An Err of {@linkcode ERROR}. */
const failed: Outcome<number, string> = Err(ERROR);

/** A Panicked of {@linkcode PAYLOAD}. */
const bug: Outcome<number, string> = Panicked(PAYLOAD);

Deno.test("mapPanicked() maps Panicked and passes Ok and Err through", () => {
	// Given: an Outcome of each variant

	// When: mapping each payload
	const subject = [ok, failed, bug].map((o) => {
		return TestSubject.mapPanicked(o, (p) => `payload ${String(p)}`);
	});

	// Then: only the panic is mapped
	assertEquals(
		subject,
		[Ok(VALUE), Err(ERROR), Panicked(`payload ${PAYLOAD}`)],
		"mapPanicked() should map only the panic's payload",
	);
	assertType<
		IsExact<(typeof subject)[number], Outcome<number, string, string>>
	>(true);
});

Deno.test("inspectPanicked() sees only a panic and returns self", () => {
	// Given: an Outcome of each variant
	const seen: unknown[] = [];

	// When: inspecting each payload
	const returned = [ok, failed, bug].map((o) => {
		return TestSubject.inspectPanicked(o, (p) => seen.push(p));
	});

	// Then: only the panic was seen, and each Outcome came back itself
	assertEquals(
		seen,
		[PAYLOAD],
		"inspectPanicked() should see only the panic's payload",
	);

	assertStrictEquals(
		returned[2],
		bug,
		"inspectPanicked() should return the Panicked itself",
	);
});

Deno.test("panicked() is Some of a panic's payload and None otherwise", () => {
	// Given: an Outcome of each variant

	// When: converting each
	const fromOk = TestSubject.panicked(ok);
	const fromErr = TestSubject.panicked(failed);
	const fromPanic = TestSubject.panicked(bug);

	// Then: only the panic is Some
	assertEquals(
		[option.isNone(fromOk), option.isNone(fromErr)],
		[true, true],
		"panicked() of an Ok or an Err should be None",
	);

	assertEquals(
		option.unwrap(fromPanic),
		PAYLOAD,
		"panicked() of a Panicked should be Some of its payload",
	);
});

Deno.test("unwrapPanicked() and expectPanicked() return a payload or throw", () => {
	// Given: a panic and an Ok
	/** The message expectPanicked() throws with. */
	const EXPECTATION = "should have thrown";

	// When: unwrapping the payload of each
	const payload = TestSubject.unwrapPanicked(bug);
	const expected = TestSubject.expectPanicked(bug, EXPECTATION);

	// Then: the panic yields its payload, and the others throw
	assertEquals(
		[payload, expected],
		[PAYLOAD, PAYLOAD],
		"unwrapPanicked() and expectPanicked() should give a panic's payload",
	);

	assertThrows(
		() => TestSubject.unwrapPanicked(ok),
		Error,
		"Outcome unwrap failed!",
		"unwrapPanicked() should throw on an Ok",
	);

	assertThrows(
		() => TestSubject.expectPanicked(failed, EXPECTATION),
		Error,
		EXPECTATION,
		"expectPanicked() should throw its message on an Err",
	);
});

Deno.test("recover() turns a panic into the handler's Ok or Err", async (t) => {
	await t.step("into Ok", () => {
		// Given: a panic, and a handler that recovers with a value
		const handler = (p: unknown): result.Result<number, boolean> => {
			return result.Ok(Number(p));
		};

		// When: recovering
		const subject = TestSubject.recover(bug, handler);

		// Then: it is Ok, and its type keeps both error sources and no panic
		assertEquals(
			subject,
			Ok(PAYLOAD),
			"a handler's Ok should become the Outcome's Ok",
		);
		assertType<
			IsExact<typeof subject, Outcome<number, Either<string, boolean>, never>>
		>(true);
	});

	await t.step("into Err, on the Right", () => {
		// Given: a panic, and a handler that recovers with an error
		const handler = (p: unknown): result.Result<number, string> => {
			return result.Err(`bug: ${String(p)}`);
		};

		// When: recovering
		const subject = TestSubject.recover(bug, handler);

		// Then: the handler's error is Right, apart from the Outcome's own
		assertEquals(
			subject,
			Err(Right(`bug: ${PAYLOAD}`)),
			"a handler's error should be the Right of the Outcome's Err",
		);
	});

	await t.step("a boundary's never error leaves only the handler's", () => {
		// Given: a boundary-shaped panic, with no error channel
		/** The boundary's payload. */
		const CAUGHT = "p";

		/** The kind of the app error the handler returns. */
		const KIND = "bug";

		const caught: Outcome<number, never> = Panicked(CAUGHT);

		// When: recovering with a handler that returns an app error
		const subject = TestSubject.recover(caught, (p) => {
			return result.Err({ kind: KIND, payload: p });
		});

		// Then: the error is Right, and intoInner reads the app error
		assertEquals(
			subject,
			Err(Right({ kind: KIND, payload: CAUGHT })),
			"the handler's app error should be the Right of the Err",
		);
		type AppError = { kind: string; payload: unknown };
		assertType<
			IsExact<typeof subject, Outcome<number, Either<never, AppError>, never>>
		>(true);
		const error = intoInner(unwrapErr(subject));
		assertType<IsExact<typeof error, AppError>>(true);
	});

	await t.step(
		"Ok passes through, and Err becomes Left, without the handler",
		() => {
			// Given: an Ok and an Err, and a counting handler
			let calls = 0;
			const handler = (): result.Result<number, string> => {
				calls++;
				return result.Ok(0);
			};

			// When: recovering each
			const subject = [ok, failed].map((o) => TestSubject.recover(o, handler));

			// Then: Ok is unchanged, the Outcome's own error is Left, and the handler never ran
			assertEquals(
				subject,
				[Ok(VALUE), Err(Left(ERROR))],
				"Ok should pass through, and the Outcome's own error become Left",
			);

			assertEquals(calls, 0, "the handler should never run without a panic");
		},
	);
});

Deno.test("resume() returns Ok or Err as a Result and rethrows a payload", () => {
	// Given: an Ok, an Err, and a panic holding an Error
	const thrown = new TypeError("x is undefined");

	// When: resuming each
	const fromOk = TestSubject.resume(ok);
	const fromErr = TestSubject.resume(failed);
	const resumed = assertThrows(
		() => TestSubject.resume(Panicked(thrown)),
		"resume() should rethrow a Panicked",
	);

	// Then: Ok and Err become a Result, and the payload is thrown unchanged
	assertEquals(
		[fromOk, fromErr],
		[result.Ok(VALUE), result.Err(ERROR)],
		"resume() should give Ok and Err as the matching Result",
	);

	assertStrictEquals(
		resumed,
		thrown,
		"resume() should throw the payload unchanged",
	);
});

Deno.test("resume() rethrows a primitive payload unchanged", () => {
	// Given: a panic holding a string, which JavaScript can throw too
	/** A primitive payload, thrown as is. */
	const PRIMITIVE = "plain string";

	const outcome: Outcome<number, string> = Panicked(PRIMITIVE);

	// When: resuming it
	let caught: unknown;
	try {
		TestSubject.resume(outcome);
	} catch (thrown: unknown) {
		caught = thrown;
	}

	// Then: the string itself was thrown, not wrapped in an Error
	assertStrictEquals(
		caught,
		PRIMITIVE,
		"resume() should throw a primitive payload itself, not wrapped in an Error",
	);
});

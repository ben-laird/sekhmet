/**
 * How the `EffectError` unwraps read one kind's payload: they give it for
 * their own kind, and for another kind panic (`expect…`, `unwrap…`) or fall
 * back (`unwrap…Or`, `unwrap…OrElse`).
 */

import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini/core";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { type EffectError, ExceptionOccurred, Failed } from "./core.ts";
import {
	expectExceptionOccurred,
	expectFailed,
	unwrapExceptionOccurred,
	unwrapExceptionOccurredOr,
	unwrapExceptionOccurredOrElse,
	unwrapFailed,
	unwrapFailedOr,
	unwrapFailedOrElse,
} from "./unwrap.ts";

Deno.test("the Failed unwraps return the typed error, or panic or fall back otherwise", async (t) => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** What a callback threw. */
	const EXCEPTION: unknown = new Error("boom");

	/** What a fallback gives instead. */
	const FALLBACK: string = "none";

	// Given: a Failed effect error and another kind
	const held: EffectError<string> = Failed(ERROR);
	const other: EffectError<string> = ExceptionOccurred(EXCEPTION);

	// When: each is unwrapped

	// Then: the Failed value gives the typed error; the other panics or falls back
	await t.step("expectFailed and unwrapFailed", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Failed";

		assertEquals(
			expectFailed(held, EXPECTATION),
			ERROR,
			"expectFailed should give the typed error",
		);

		assertEquals(
			unwrapFailed(held),
			ERROR,
			"unwrapFailed should give the typed error",
		);

		assertThrows(
			() => expectFailed(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectFailed on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapFailed(other),
			Panic,
			"EffectError unwrapFailed failed!",
			"unwrapFailed on another kind should panic",
		);
	});
	await t.step("unwrapFailedOr and unwrapFailedOrElse", () => {
		assertEquals(
			unwrapFailedOr(held, FALLBACK),
			ERROR,
			"unwrapFailedOr should give the typed error",
		);

		assertEquals(
			unwrapFailedOr(other, FALLBACK),
			FALLBACK,
			"unwrapFailedOr should fall back on another kind",
		);

		assertEquals(
			unwrapFailedOrElse(held, () => FALLBACK),
			ERROR,
			"unwrapFailedOrElse should give the typed error",
		);

		assertEquals(
			unwrapFailedOrElse(other, (value) =>
				value === other ? FALLBACK : ERROR,
			),
			FALLBACK,
			"unwrapFailedOrElse should compute the fallback from the value",
		);
	});
});

Deno.test("the ExceptionOccurred unwraps return the thrown exception, or panic or fall back otherwise", async (t) => {
	/** What a callback threw. */
	const EXCEPTION: unknown = new Error("boom");

	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** What a fallback gives instead. */
	const FALLBACK: unknown = "none";

	// Given: a ExceptionOccurred effect error and another kind
	const held: EffectError<string> = ExceptionOccurred(EXCEPTION);
	const other: EffectError<string> = Failed(ERROR);

	// When: each is unwrapped

	// Then: the ExceptionOccurred value gives the thrown exception; the other panics or falls back
	await t.step("expectExceptionOccurred and unwrapExceptionOccurred", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be ExceptionOccurred";

		assertEquals(
			expectExceptionOccurred(held, EXPECTATION),
			EXCEPTION,
			"expectExceptionOccurred should give the thrown exception",
		);

		assertEquals(
			unwrapExceptionOccurred(held),
			EXCEPTION,
			"unwrapExceptionOccurred should give the thrown exception",
		);

		assertThrows(
			() => expectExceptionOccurred(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectExceptionOccurred on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapExceptionOccurred(other),
			Panic,
			"EffectError unwrapExceptionOccurred failed!",
			"unwrapExceptionOccurred on another kind should panic",
		);
	});
	await t.step(
		"unwrapExceptionOccurredOr and unwrapExceptionOccurredOrElse",
		() => {
			assertEquals(
				unwrapExceptionOccurredOr(held, FALLBACK),
				EXCEPTION,
				"unwrapExceptionOccurredOr should give the thrown exception",
			);

			assertEquals(
				unwrapExceptionOccurredOr(other, FALLBACK),
				FALLBACK,
				"unwrapExceptionOccurredOr should fall back on another kind",
			);

			assertEquals(
				unwrapExceptionOccurredOrElse(held, () => FALLBACK),
				EXCEPTION,
				"unwrapExceptionOccurredOrElse should give the thrown exception",
			);

			assertEquals(
				unwrapExceptionOccurredOrElse(other, (value) =>
					value === other ? FALLBACK : EXCEPTION,
				),
				FALLBACK,
				"unwrapExceptionOccurredOrElse should compute the fallback from the value",
			);
		},
	);
});

Deno.test("a failed unwrap panics with enum's UnexpectedVariant issue, holding the effect error and its payload", () => {
	// Given: a Failed effect error, which is not ExceptionOccurred
	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** The caller's expectation, which the panic should carry. */
	const EXPECTATION = "must be ExceptionOccurred";

	const other: EffectError<string> = Failed(ERROR);

	// When: it is expected to be ExceptionOccurred
	const thrown = assertThrows(
		() => expectExceptionOccurred(other, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectExceptionOccurred on another kind should panic with the expectation",
	);

	// Then: the cause is an issue saying ExceptionOccurred was expected, holding the value and its payload
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(cause),
		{ expected: ["ExceptionOccurred"], actual: other, cause: ERROR },
		"the issue should hold the kind expected, the effect error, and its payload as the cause",
	);
});

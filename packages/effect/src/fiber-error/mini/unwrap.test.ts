/**
 * How the `FiberError` unwraps read one kind's payload: they give it for
 * their own kind, and for another kind panic (`expect…`, `unwrap…`) or fall
 * back (`unwrap…Or`, `unwrap…OrElse`).
 */

import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini/core";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { Cancelled, Failed, type FiberError, Panicked } from "./core.ts";
import {
	expectFailed,
	expectPanicked,
	unwrapFailed,
	unwrapFailedOr,
	unwrapFailedOrElse,
	unwrapPanicked,
	unwrapPanickedOr,
	unwrapPanickedOrElse,
} from "./unwrap.ts";

Deno.test("the Failed unwraps return the typed error, or panic or fall back otherwise", async (t) => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** What a fallback gives instead. */
	const FALLBACK: string = "none";

	// Given: a Failed fiber error and another kind
	const held: FiberError<string> = Failed(ERROR);
	const other: FiberError<string> = Cancelled();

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
			"FiberError unwrapFailed failed!",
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

Deno.test("the Panicked unwraps return the thrown exception, or panic or fall back otherwise", async (t) => {
	/** What the effect threw. */
	const EXCEPTION: unknown = new Error("boom");

	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** What a fallback gives instead. */
	const FALLBACK: unknown = "none";

	// Given: a Panicked fiber error and another kind
	const held: FiberError<string> = Panicked(EXCEPTION);
	const other: FiberError<string> = Failed(ERROR);

	// When: each is unwrapped

	// Then: the Panicked value gives the thrown exception; the other panics or falls back
	await t.step("expectPanicked and unwrapPanicked", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Panicked";

		assertEquals(
			expectPanicked(held, EXPECTATION),
			EXCEPTION,
			"expectPanicked should give the thrown exception",
		);

		assertEquals(
			unwrapPanicked(held),
			EXCEPTION,
			"unwrapPanicked should give the thrown exception",
		);

		assertThrows(
			() => expectPanicked(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectPanicked on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapPanicked(other),
			Panic,
			"FiberError unwrapPanicked failed!",
			"unwrapPanicked on another kind should panic",
		);
	});
	await t.step("unwrapPanickedOr and unwrapPanickedOrElse", () => {
		assertEquals(
			unwrapPanickedOr(held, FALLBACK),
			EXCEPTION,
			"unwrapPanickedOr should give the thrown exception",
		);

		assertEquals(
			unwrapPanickedOr(other, FALLBACK),
			FALLBACK,
			"unwrapPanickedOr should fall back on another kind",
		);

		assertEquals(
			unwrapPanickedOrElse(held, () => FALLBACK),
			EXCEPTION,
			"unwrapPanickedOrElse should give the thrown exception",
		);

		assertEquals(
			unwrapPanickedOrElse(other, (value) =>
				value === other ? FALLBACK : EXCEPTION,
			),
			FALLBACK,
			"unwrapPanickedOrElse should compute the fallback from the value",
		);
	});
});

Deno.test("a failed unwrap panics with enum's UnexpectedVariant issue, holding the fiber error and its payload", () => {
	// Given: a Panicked fiber error, which is not Failed
	/** What the effect threw. */
	const EXCEPTION: unknown = new Error("boom");

	/** The caller's expectation, which the panic should carry. */
	const EXPECTATION = "must be Failed";

	const other: FiberError<string> = Panicked(EXCEPTION);

	// When: it is expected to be Failed
	const thrown = assertThrows(
		() => expectFailed(other, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectFailed on another kind should panic with the expectation",
	);

	// Then: the cause is an issue saying Failed was expected, holding the value and its payload
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(cause),
		{ expected: ["Failed"], actual: other, cause: EXCEPTION },
		"the issue should hold the kind expected, the fiber error, and its payload as the cause",
	);
});

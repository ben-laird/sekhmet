/**
 * How the `SetupEnd` unwraps read one kind's value: they give it for their
 * own kind, and for another kind panic (`expect…`, `unwrap…`) or fall back
 * (`unwrap…Or`, `unwrap…OrElse`).
 */

import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { Ended, InitPanicked, type SetupEnd } from "./core.ts";
import {
	expectEnded,
	expectInitPanicked,
	unwrapEnded,
	unwrapEndedOr,
	unwrapEndedOrElse,
	unwrapInitPanicked,
	unwrapInitPanickedOr,
	unwrapInitPanickedOrElse,
} from "./unwrap.ts";

/**
 * The panic `init` panicked with, made per test: a `Panic` draws a random
 * id, which workerd forbids at module scope.
 */
function handshakeFailure(): Panic<unknown> {
	return new Panic({ message: "handshake failed", cause: null });
}

Deno.test("the Ended unwraps return the cause the resource's lifetime ended with, or panic or fall back otherwise", async (t) => {
	/** The panic `init` panicked with. */
	const FAILURE = handshakeFailure();

	/** The cause the resource's lifetime ended with. */
	const CAUSE = "done";

	/** A stand-in cause, for a setup end that isn't `Ended`. */
	const FALLBACK = "none";

	// Given: an Ended setup end and another
	const held: SetupEnd<string> = Ended(CAUSE);
	const other: SetupEnd<string> = InitPanicked(FAILURE);

	// When: each is unwrapped

	// Then: the Ended setup end gives the cause the resource's lifetime ended with; the other panics or falls back
	await t.step("expectEnded and unwrapEnded", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Ended";

		assertEquals(
			expectEnded(held, EXPECTATION),
			CAUSE,
			"expectEnded should give an Ended setup end's cause",
		);

		assertEquals(
			unwrapEnded(held),
			CAUSE,
			"unwrapEnded should give an Ended setup end's cause",
		);

		assertThrows(
			() => expectEnded(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectEnded on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapEnded(other),
			Panic,
			"SetupEnd unwrapEnded failed!",
			"unwrapEnded on another kind should panic",
		);
	});

	await t.step("unwrapEndedOr and unwrapEndedOrElse", () => {
		assertEquals(
			unwrapEndedOr(held, FALLBACK),
			CAUSE,
			"unwrapEndedOr should give an Ended setup end's own cause",
		);

		assertEquals(
			unwrapEndedOr(other, FALLBACK),
			FALLBACK,
			"unwrapEndedOr should fall back on another kind",
		);

		assertEquals(
			unwrapEndedOrElse(held, () => FALLBACK),
			CAUSE,
			"unwrapEndedOrElse should give an Ended setup end's own cause",
		);

		assertEquals(
			unwrapEndedOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the setup end it replaces",
				);
				return FALLBACK;
			}),
			FALLBACK,
			"unwrapEndedOrElse should fall back on another kind",
		);
	});
});

Deno.test("the InitPanicked unwraps return the panic `init` panicked with, or panic or fall back otherwise", async (t) => {
	/** The panic `init` panicked with. */
	const FAILURE = handshakeFailure();

	/** A stand-in panic, for a setup end that isn't `InitPanicked`. */
	const FALLBACK = new Panic({ message: "none", cause: null });

	// Given: an InitPanicked setup end and another
	const held: SetupEnd<string> = InitPanicked(FAILURE);
	const other: SetupEnd<string> = Ended("done");

	// When: each is unwrapped

	// Then: the InitPanicked setup end gives the panic `init` panicked with; the other panics or falls back
	await t.step("expectInitPanicked and unwrapInitPanicked", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be InitPanicked";

		assertEquals(
			expectInitPanicked(held, EXPECTATION),
			FAILURE,
			"expectInitPanicked should give an InitPanicked setup end's panic",
		);

		assertEquals(
			unwrapInitPanicked(held),
			FAILURE,
			"unwrapInitPanicked should give an InitPanicked setup end's panic",
		);

		assertThrows(
			() => expectInitPanicked(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectInitPanicked on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapInitPanicked(other),
			Panic,
			"SetupEnd unwrapInitPanicked failed!",
			"unwrapInitPanicked on another kind should panic",
		);
	});

	await t.step("unwrapInitPanickedOr and unwrapInitPanickedOrElse", () => {
		assertEquals(
			unwrapInitPanickedOr(held, FALLBACK),
			FAILURE,
			"unwrapInitPanickedOr should give an InitPanicked setup end's own panic",
		);

		assertEquals(
			unwrapInitPanickedOr(other, FALLBACK),
			FALLBACK,
			"unwrapInitPanickedOr should fall back on another kind",
		);

		assertEquals(
			unwrapInitPanickedOrElse(held, () => FALLBACK),
			FAILURE,
			"unwrapInitPanickedOrElse should give an InitPanicked setup end's own panic",
		);

		assertEquals(
			unwrapInitPanickedOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the setup end it replaces",
				);
				return FALLBACK;
			}),
			FALLBACK,
			"unwrapInitPanickedOrElse should fall back on another kind",
		);
	});
});

Deno.test("a failed SetupEnd unwrap panics with an enum/UnexpectedVariant issue holding the setup end and init's panic", () => {
	// Given: a setup end whose init panicked
	const failure = handshakeFailure();
	const setupEnd: SetupEnd<string> = InitPanicked(failure);

	// When: it is unwrapped as Ended
	const thrown = assertThrows(
		() => unwrapEnded(setupEnd),
		Panic,
		"SetupEnd unwrapEnded failed!",
		"unwrapEnded on InitPanicked should panic",
	);

	// Then: the cause is enum's issue, holding the kind expected, the setup end, and init's panic
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(cause),
		{ expected: ["Ended"], actual: setupEnd, cause: failure },
		"the issue should hold the kind expected, the setup end, and init's panic as the cause",
	);
});

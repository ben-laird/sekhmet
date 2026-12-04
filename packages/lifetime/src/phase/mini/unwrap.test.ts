/**
 * How the `Phase` unwraps read one kind's value: they give it for their
 * own kind, and for another kind panic (`expect…`, `unwrap…`) or fall back
 * (`unwrap…Or`, `unwrap…OrElse`).
 */

import { Ok } from "@sekhmet/enum/result/mini";
import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { Alive, Ended, Ending, type Phase } from "./core.ts";
import {
	expectAlive,
	expectEnded,
	expectEnding,
	unwrapAlive,
	unwrapAliveOr,
	unwrapAliveOrElse,
	unwrapEnded,
	unwrapEndedOr,
	unwrapEndedOrElse,
	unwrapEnding,
	unwrapEndingOr,
	unwrapEndingOrElse,
} from "./unwrap.ts";

Deno.test("the Alive unwraps return the value it holds, or panic or fall back otherwise", async (t) => {
	/** The value the lifetime holds: the port it serves on. */
	const PORT = 5432;

	/** A stand-in value, for a phase that isn't `Alive`. */
	const FALLBACK = 0;

	// Given: an Alive phase and another
	const held: Phase<number, string> = Alive(PORT);
	const other: Phase<number, string> = Ending("shutdown");

	// When: each is unwrapped

	// Then: the Alive phase gives the value it holds; the other panics or falls back
	await t.step("expectAlive and unwrapAlive", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Alive";

		assertEquals(
			expectAlive(held, EXPECTATION),
			PORT,
			"expectAlive should give an Alive phase's value",
		);

		assertEquals(
			unwrapAlive(held),
			PORT,
			"unwrapAlive should give an Alive phase's value",
		);

		assertThrows(
			() => expectAlive(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectAlive on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapAlive(other),
			Panic,
			"Phase unwrapAlive failed!",
			"unwrapAlive on another kind should panic",
		);
	});

	await t.step("unwrapAliveOr and unwrapAliveOrElse", () => {
		assertEquals(
			unwrapAliveOr(held, FALLBACK),
			PORT,
			"unwrapAliveOr should give an Alive phase's own value",
		);

		assertEquals(
			unwrapAliveOr(other, FALLBACK),
			FALLBACK,
			"unwrapAliveOr should fall back on another kind",
		);

		assertEquals(
			unwrapAliveOrElse(held, () => FALLBACK),
			PORT,
			"unwrapAliveOrElse should give an Alive phase's own value",
		);

		assertEquals(
			unwrapAliveOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the phase it replaces",
				);
				return FALLBACK;
			}),
			FALLBACK,
			"unwrapAliveOrElse should fall back on another kind",
		);
	});
});

Deno.test("the Ending unwraps return the cause it is ending with, or panic or fall back otherwise", async (t) => {
	/** The cause the lifetime ends with. */
	const CAUSE = "shutdown";

	/** A stand-in cause, for a phase that isn't `Ending`. */
	const FALLBACK = "none";

	// Given: an Ending phase and another
	const held: Phase<number, string> = Ending(CAUSE);
	const other: Phase<number, string> = Ended(Ok("done"));

	// When: each is unwrapped

	// Then: the Ending phase gives the cause it is ending with; the other panics or falls back
	await t.step("expectEnding and unwrapEnding", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Ending";

		assertEquals(
			expectEnding(held, EXPECTATION),
			CAUSE,
			"expectEnding should give an Ending phase's cause",
		);

		assertEquals(
			unwrapEnding(held),
			CAUSE,
			"unwrapEnding should give an Ending phase's cause",
		);

		assertThrows(
			() => expectEnding(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectEnding on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapEnding(other),
			Panic,
			"Phase unwrapEnding failed!",
			"unwrapEnding on another kind should panic",
		);
	});

	await t.step("unwrapEndingOr and unwrapEndingOrElse", () => {
		assertEquals(
			unwrapEndingOr(held, FALLBACK),
			CAUSE,
			"unwrapEndingOr should give an Ending phase's own cause",
		);

		assertEquals(
			unwrapEndingOr(other, FALLBACK),
			FALLBACK,
			"unwrapEndingOr should fall back on another kind",
		);

		assertEquals(
			unwrapEndingOrElse(held, () => FALLBACK),
			CAUSE,
			"unwrapEndingOrElse should give an Ending phase's own cause",
		);

		assertEquals(
			unwrapEndingOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the phase it replaces",
				);
				return FALLBACK;
			}),
			FALLBACK,
			"unwrapEndingOrElse should fall back on another kind",
		);
	});
});

Deno.test("the Ended unwraps return the report its teardown ended with, or panic or fall back otherwise", async (t) => {
	/** A clean end's report, holding its cause. */
	const REPORT = Ok("done");

	/** A stand-in report, for a phase that isn't `Ended`. */
	const FALLBACK = Ok("none");

	// Given: an Ended phase and another
	const held: Phase<number, string> = Ended(REPORT);
	const other: Phase<number, string> = Alive(5432);

	// When: each is unwrapped

	// Then: the Ended phase gives the report its teardown ended with; the other panics or falls back
	await t.step("expectEnded and unwrapEnded", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Ended";

		assertEquals(
			expectEnded(held, EXPECTATION),
			REPORT,
			"expectEnded should give an Ended phase's report",
		);

		assertEquals(
			unwrapEnded(held),
			REPORT,
			"unwrapEnded should give an Ended phase's report",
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
			"Phase unwrapEnded failed!",
			"unwrapEnded on another kind should panic",
		);
	});

	await t.step("unwrapEndedOr and unwrapEndedOrElse", () => {
		assertEquals(
			unwrapEndedOr(held, FALLBACK),
			REPORT,
			"unwrapEndedOr should give an Ended phase's own report",
		);

		assertEquals(
			unwrapEndedOr(other, FALLBACK),
			FALLBACK,
			"unwrapEndedOr should fall back on another kind",
		);

		assertEquals(
			unwrapEndedOrElse(held, () => FALLBACK),
			REPORT,
			"unwrapEndedOrElse should give an Ended phase's own report",
		);

		assertEquals(
			unwrapEndedOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the phase it replaces",
				);
				return FALLBACK;
			}),
			FALLBACK,
			"unwrapEndedOrElse should fall back on another kind",
		);
	});
});

Deno.test("a failed Phase unwrap panics with an enum/UnexpectedVariant issue holding the phase and its payload", () => {
	/** The cause the lifetime is ending with. */
	const SHUTDOWN = "shutdown";

	// Given: an Ending phase
	const phase: Phase<number, string> = Ending(SHUTDOWN);

	// When: it is unwrapped as Alive
	const thrown = assertThrows(
		() => unwrapAlive(phase),
		Panic,
		"Phase unwrapAlive failed!",
		"unwrapAlive on an Ending phase should panic",
	);

	// Then: the cause is enum's issue, holding the kind expected, the phase, and its payload
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(cause),
		{ expected: ["Alive"], actual: phase, cause: SHUTDOWN },
		"the issue should hold the kind expected, the phase, and the cause it is ending with",
	);
});

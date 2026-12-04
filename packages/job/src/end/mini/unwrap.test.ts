/**
 * The JobEnd unwraps: for each variant that holds a payload (`Succeeded`,
 * `Failed`, `Blocked`), they give it, and panic or fall back on another kind.
 */
import { code, message, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { Blocked, Cancelled, Failed, type JobEnd, Succeeded } from "./core.ts";
import {
	expect,
	expectBlocked,
	expectFailed,
	unwrap,
	unwrapBlocked,
	unwrapBlockedOr,
	unwrapBlockedOrElse,
	unwrapFailed,
	unwrapFailedOr,
	unwrapFailedOrElse,
	unwrapOr,
	unwrapOrElse,
} from "./unwrap.ts";

/** The message an `expect…` panics with. */
const EXPECTATION = "the job should have ended this way";

/** What the succeeding job returned. */
const OUT_DIR = "dist";

/** The job a blocked job waited on. */
const BLOCKERS: readonly string[] = ["lint"];

Deno.test("Succeeded's unwraps", async (t) => {
	// Given: a succeeded outcome and a cancelled one
	const held: JobEnd<string> = Succeeded(OUT_DIR);
	const other: JobEnd<string> = Cancelled();

	await t.step("expect and unwrap", () => {
		// When: each is unwrapped

		// Then: the success gives its value, and the other panics
		assertEquals(
			expect(held, EXPECTATION),
			OUT_DIR,
			"expect should give a success's value",
		);

		assertEquals(unwrap(held), OUT_DIR, "unwrap should give a success's value");

		assertThrows(
			() => expect(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expect on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrap(other),
			Panic,
			"JobEnd unwrap failed!",
			"unwrap on another kind should panic",
		);
	});

	await t.step("unwrapOr and unwrapOrElse", () => {
		// Given: a fallback
		/** What a job that didn't succeed falls back to. */
		const FALLBACK = "none";

		// When: each is unwrapped with it

		// Then: the success ignores it, and the other takes it
		assertEquals(
			unwrapOr(held, FALLBACK),
			OUT_DIR,
			"unwrapOr should give a success's value",
		);

		assertEquals(
			unwrapOr(other, FALLBACK),
			FALLBACK,
			"unwrapOr should fall back on another kind",
		);

		assertEquals(
			unwrapOrElse(other, (end) => {
				assertStrictEquals(
					end,
					other,
					"the fallback should be given the outcome",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapOrElse should compute the fallback on another kind",
		);
	});
});

Deno.test("Failed's unwraps", async (t) => {
	// Given: a failed outcome and a succeeded one
	const failure = new Error("boom");
	const held: JobEnd<string> = Failed(failure);
	const other: JobEnd<string> = Succeeded(OUT_DIR);

	await t.step("expectFailed and unwrapFailed", () => {
		// When: each is unwrapped

		// Then: the failure gives its error, and the other panics
		assertStrictEquals(
			expectFailed(held, EXPECTATION),
			failure,
			"expectFailed should give a failure's error",
		);

		assertStrictEquals(
			unwrapFailed(held),
			failure,
			"unwrapFailed should give a failure's error",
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
			"JobEnd unwrapFailed failed!",
			"unwrapFailed on another kind should panic",
		);
	});

	await t.step("unwrapFailedOr and unwrapFailedOrElse", () => {
		// Given: a fallback error
		const fallback = new Error("no failure");

		// When: each is unwrapped with it

		// Then: the failure ignores it, and the other takes it
		assertStrictEquals(
			unwrapFailedOr(held, fallback),
			failure,
			"unwrapFailedOr should give a failure's error",
		);

		assertStrictEquals(
			unwrapFailedOr(other, fallback),
			fallback,
			"unwrapFailedOr should fall back on another kind",
		);

		assertStrictEquals(
			unwrapFailedOrElse(other, () => fallback),
			fallback,
			"unwrapFailedOrElse should compute the fallback on another kind",
		);
	});
});

Deno.test("Blocked's unwraps", async (t) => {
	// Given: a blocked outcome and a succeeded one
	const held: JobEnd<string> = Blocked(BLOCKERS);
	const other: JobEnd<string> = Succeeded(OUT_DIR);

	await t.step("expectBlocked and unwrapBlocked", () => {
		// When: each is unwrapped

		// Then: the blocked one gives its blockers, and the other panics
		assertEquals(
			expectBlocked(held, EXPECTATION),
			BLOCKERS,
			"expectBlocked should give the needs that blocked it",
		);

		assertEquals(
			unwrapBlocked(held),
			BLOCKERS,
			"unwrapBlocked should give the needs that blocked it",
		);

		assertThrows(
			() => expectBlocked(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectBlocked on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapBlocked(other),
			Panic,
			"JobEnd unwrapBlocked failed!",
			"unwrapBlocked on another kind should panic",
		);
	});

	await t.step("unwrapBlockedOr and unwrapBlockedOrElse", () => {
		// When: each is unwrapped with an empty fallback

		// Then: the blocked one ignores it, and the other takes it
		assertEquals(
			unwrapBlockedOr(held, []),
			BLOCKERS,
			"unwrapBlockedOr should give the needs that blocked it",
		);

		assertEquals(
			unwrapBlockedOr(other, []),
			[],
			"unwrapBlockedOr should fall back on another kind",
		);

		assertEquals(
			unwrapBlockedOrElse(other, () => []),
			[],
			"unwrapBlockedOrElse should compute the fallback on another kind",
		);
	});
});

Deno.test("a failed unwrap panics with enum's UnexpectedVariant issue, holding the outcome and what its body threw", () => {
	// Given: a failed outcome
	/** What the failed job's body threw. */
	const FAILURE = "boom";

	const outcome: JobEnd<string> = Failed(FAILURE);

	// When: it is unwrapped as a success
	const thrown = assertThrows(
		() => expect(outcome, EXPECTATION),
		Panic,
		EXPECTATION,
		"expect on a Failed outcome should panic",
	);

	// Then: the panic is named after enum's code, and its cause is that issue
	assertEquals(
		thrown.name,
		"Panic (enum/UnexpectedVariant)",
		"the panic should be named after the issue's code",
	);

	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		message(cause),
		"Expected Succeeded, found Failed.",
		"the issue's message should name the kind expected and the kind found",
	);

	assertEquals(
		value(cause),
		{ expected: ["Succeeded"], actual: outcome, cause: FAILURE },
		"the issue should hold the kind expected, the outcome, and what its body threw as the cause",
	);
});

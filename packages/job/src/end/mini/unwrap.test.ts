/**
 * The JobEnd unwraps: for each variant that holds a payload (`Succeeded`,
 * `Failed`, `Blocked`), they give it, and panic or fall back on another kind.
 */
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { Blocked, Cancelled, Failed, type JobEnd, Succeeded } from "./core.ts";
import {
	expectBlocked,
	expectFailed,
	expectSucceeded,
	unwrapBlocked,
	unwrapBlockedOr,
	unwrapBlockedOrElse,
	unwrapFailed,
	unwrapFailedOr,
	unwrapFailedOrElse,
	unwrapSucceeded,
	unwrapSucceededOr,
	unwrapSucceededOrElse,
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

	await t.step("expectSucceeded and unwrapSucceeded", () => {
		// When: each is unwrapped

		// Then: the success gives its value, and the other panics
		assertEquals(
			expectSucceeded(held, EXPECTATION),
			OUT_DIR,
			"expectSucceeded should give a success's value",
		);

		assertEquals(
			unwrapSucceeded(held),
			OUT_DIR,
			"unwrapSucceeded should give a success's value",
		);

		assertThrows(
			() => expectSucceeded(other, EXPECTATION),
			Error,
			EXPECTATION,
			"expectSucceeded on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapSucceeded(other),
			Error,
			"JobEnd unwrapSucceeded failed!",
			"unwrapSucceeded on another kind should panic",
		);
	});

	await t.step("unwrapSucceededOr and unwrapSucceededOrElse", () => {
		// Given: a fallback
		/** What a job that didn't succeed falls back to. */
		const FALLBACK = "none";

		// When: each is unwrapped with it

		// Then: the success ignores it, and the other takes it
		assertEquals(
			unwrapSucceededOr(held, FALLBACK),
			OUT_DIR,
			"unwrapSucceededOr should give a success's value",
		);

		assertEquals(
			unwrapSucceededOr(other, FALLBACK),
			FALLBACK,
			"unwrapSucceededOr should fall back on another kind",
		);

		assertEquals(
			unwrapSucceededOrElse(other, (end) => {
				assertStrictEquals(
					end,
					other,
					"the fallback should be given the outcome",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapSucceededOrElse should compute the fallback on another kind",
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
			Error,
			EXPECTATION,
			"expectFailed on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapFailed(other),
			Error,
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
			Error,
			EXPECTATION,
			"expectBlocked on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapBlocked(other),
			Error,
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

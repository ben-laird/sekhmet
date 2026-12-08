/**
 * How the `GuardError` unwraps read one kind's value: they give it for
 * their own kind, and for another kind panic (`expect…`, `unwrap…`) or fall
 * back (`unwrap…Or`, `unwrap…OrElse`).
 */

import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/primordials/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { Blocked, Failed } from "./core.ts";
import {
	expectBlocked,
	expectFailed,
	unwrapBlocked,
	unwrapBlockedOr,
	unwrapBlockedOrElse,
	unwrapFailed,
	unwrapFailedOr,
	unwrapFailedOrElse,
} from "./unwrap.ts";

Deno.test("the Failed unwraps return its error, or panic or fall back otherwise", async (t) => {
	/** The guarded call's own error. */
	const ERROR = "timeout";

	// Given: a Failed value and another
	const held = Failed<string, string>(ERROR);
	const other = Blocked<string, string>("open");

	// When: each is unwrapped

	// Then: the Failed value gives its error; the other panics or falls back
	await t.step("expectFailed and unwrapFailed", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Failed";

		assertEquals(
			expectFailed(held, EXPECTATION),
			ERROR,
			"expectFailed should give a Failed error's own error",
		);

		assertEquals(
			unwrapFailed(held),
			ERROR,
			"unwrapFailed should give a Failed error's own error",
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
			"GuardError unwrapFailed failed!",
			"unwrapFailed on another kind should panic",
		);
	});
	await t.step("unwrapFailedOr and unwrapFailedOrElse", () => {
		const fallback = "none" as const;

		assertEquals(
			unwrapFailedOr(held, fallback),
			ERROR,
			"unwrapFailedOr should give a Failed error's own error",
		);

		assertEquals(
			unwrapFailedOr(other, fallback),
			fallback,
			"unwrapFailedOr should fall back on another kind",
		);

		assertEquals(
			unwrapFailedOrElse(held, () => fallback),
			ERROR,
			"unwrapFailedOrElse should give a Failed error's own error",
		);

		assertEquals(
			unwrapFailedOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the guard error it replaces",
				);
				return fallback;
			}),
			fallback,
			"unwrapFailedOrElse should fall back on another kind",
		);
	});
});

Deno.test("the Blocked unwraps return its details, or panic or fall back otherwise", async (t) => {
	/** Why the breaker blocked the call. */
	const DETAILS = "open";

	// Given: a Blocked value and another
	const held = Blocked<string, string>(DETAILS);
	const other = Failed<string, string>("timeout");

	// When: each is unwrapped

	// Then: the Blocked value gives its details; the other panics or falls back
	await t.step("expectBlocked and unwrapBlocked", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Blocked";

		assertEquals(
			expectBlocked(held, EXPECTATION),
			DETAILS,
			"expectBlocked should give a Blocked error's details",
		);

		assertEquals(
			unwrapBlocked(held),
			DETAILS,
			"unwrapBlocked should give a Blocked error's details",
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
			"GuardError unwrapBlocked failed!",
			"unwrapBlocked on another kind should panic",
		);
	});
	await t.step("unwrapBlockedOr and unwrapBlockedOrElse", () => {
		const fallback = "none" as const;

		assertEquals(
			unwrapBlockedOr(held, fallback),
			DETAILS,
			"unwrapBlockedOr should give a Blocked error's own details",
		);

		assertEquals(
			unwrapBlockedOr(other, fallback),
			fallback,
			"unwrapBlockedOr should fall back on another kind",
		);

		assertEquals(
			unwrapBlockedOrElse(held, () => fallback),
			DETAILS,
			"unwrapBlockedOrElse should give a Blocked error's own details",
		);

		assertEquals(
			unwrapBlockedOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the guard error it replaces",
				);
				return fallback;
			}),
			fallback,
			"unwrapBlockedOrElse should fall back on another kind",
		);
	});
});

Deno.test("a failed unwrap's cause is an enum/UnexpectedVariant issue holding the error and its payload", () => {
	/** The open-state policy's answer a blocked call holds. */
	const ANSWER = "open";

	/** The caller's expectation, which the panic should carry. */
	const EXPECTATION = "must be Failed";

	// Given: a Blocked guard error
	const blocked = Blocked<string, string>(ANSWER);

	// When: it is expected to be Failed
	const thrown = assertThrows(
		() => expectFailed(blocked, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectFailed on a Blocked error should panic with the expectation",
	);

	// Then: the cause is enum's issue, naming the kind expected and holding the error
	const issue = readIssue(thrown.cause);

	assert(issue !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(issue),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(issue),
		{ expected: ["Failed"], actual: blocked, cause: ANSWER },
		"the issue should hold the kind expected, the error, and its payload as the cause",
	);
});

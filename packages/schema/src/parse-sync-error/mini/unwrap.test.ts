/**
 * How a `ParseSyncError`'s unwraps get the schema's error out of a
 * rejection: `expectParseError` and `unwrapParseError` panic on an async
 * parse, and `unwrapParseErrorOr` and `unwrapParseErrorOrElse` fall back.
 */

import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { ParseError, UnexpectedAsyncParse } from "./core.ts";
import {
	expectParseError,
	unwrapParseError,
	unwrapParseErrorOr,
	unwrapParseErrorOrElse,
} from "./unwrap.ts";

Deno.test("the ParseError unwraps return its error, or panic or fall back otherwise", async (t) => {
	/** The schema's own error. */
	const ERROR = "odd";

	/** What an async parse falls back to. */
	const FALLBACK = "async";

	// Given: a rejection and an async parse
	const held = ParseError(ERROR);
	const other = UnexpectedAsyncParse<string>();

	// When: each is unwrapped

	// Then: the rejection gives its error; the async parse panics or falls back
	await t.step("expectParseError and unwrapParseError", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be rejected";

		assertEquals(
			expectParseError(held, EXPECTATION),
			ERROR,
			"expectParseError should give a rejection's error",
		);

		assertEquals(
			unwrapParseError(held),
			ERROR,
			"unwrapParseError should give a rejection's error",
		);

		assertThrows(
			() => expectParseError(other, EXPECTATION),
			Error,
			EXPECTATION,
			"expectParseError on an async parse should panic with the expectation",
		);

		assertThrows(
			() => unwrapParseError(other),
			Error,
			"ParseSyncError unwrapParseError failed!",
			"unwrapParseError on an async parse should panic",
		);
	});
	await t.step("unwrapParseErrorOr and unwrapParseErrorOrElse", () => {
		assertEquals(
			[unwrapParseErrorOr(held, FALLBACK), unwrapParseErrorOr(other, FALLBACK)],
			[ERROR, FALLBACK],
			"unwrapParseErrorOr should give the error, or the fallback",
		);

		assertEquals(
			unwrapParseErrorOrElse(held, () => FALLBACK),
			ERROR,
			"unwrapParseErrorOrElse should give a rejection's error",
		);

		assertEquals(
			unwrapParseErrorOrElse(other, (self) => {
				assertStrictEquals(
					self,
					other,
					"the fallback should receive the async parse itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapParseErrorOrElse should compute the fallback for an async parse",
		);
	});
});

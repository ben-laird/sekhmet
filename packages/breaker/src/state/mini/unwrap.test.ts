/**
 * How the `BreakerState` unwraps read one kind's value: they give it for
 * their own kind, and for another kind panic (`expect…`, `unwrap…`) or fall
 * back (`unwrap…Or`, `unwrap…OrElse`).
 */

import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/primordials/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { Closed, HalfOpen, Open } from "./core.ts";
import {
	expectClosed,
	expectHalfOpen,
	expectOpen,
	unwrapClosed,
	unwrapClosedOr,
	unwrapClosedOrElse,
	unwrapHalfOpen,
	unwrapHalfOpenOr,
	unwrapHalfOpenOrElse,
	unwrapOpen,
	unwrapOpenOr,
	unwrapOpenOrElse,
} from "./unwrap.ts";

Deno.test("the Closed unwraps return its count, or panic or fall back otherwise", async (t) => {
	/** A closed breaker's count: two failures in a row, in the first era. */
	const COUNT = { failures: 2, era: 0 };

	// Given: a Closed value and another
	const held = Closed(COUNT);
	const other = Open(1_000);

	// When: each is unwrapped

	// Then: the Closed value gives its count; the other panics or falls back
	await t.step("expectClosed and unwrapClosed", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Closed";

		assertEquals(
			expectClosed(held, EXPECTATION),
			COUNT,
			"expectClosed should give a Closed snapshot's count",
		);

		assertEquals(
			unwrapClosed(held),
			COUNT,
			"unwrapClosed should give a Closed snapshot's count",
		);

		assertThrows(
			() => expectClosed(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectClosed on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapClosed(other),
			Panic,
			"BreakerState unwrapClosed failed!",
			"unwrapClosed on another kind should panic",
		);
	});
	await t.step("unwrapClosedOr and unwrapClosedOrElse", () => {
		const fallback = { failures: 0, era: 0 } as const;

		assertEquals(
			unwrapClosedOr(held, fallback),
			COUNT,
			"unwrapClosedOr should give a Closed snapshot's own count",
		);

		assertEquals(
			unwrapClosedOr(other, fallback),
			fallback,
			"unwrapClosedOr should fall back on another kind",
		);

		assertEquals(
			unwrapClosedOrElse(held, () => fallback),
			COUNT,
			"unwrapClosedOrElse should give a Closed snapshot's own count",
		);

		assertEquals(
			unwrapClosedOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the snapshot it replaces",
				);
				return fallback;
			}),
			fallback,
			"unwrapClosedOrElse should fall back on another kind",
		);
	});
});

Deno.test("the Open unwraps return its time it opened, or panic or fall back otherwise", async (t) => {
	/** When the breaker opened, by its clock. */
	const SINCE = 1_000;

	// Given: an Open value and another
	const held = Open(SINCE);
	const other = HalfOpen(1);

	// When: each is unwrapped

	// Then: the Open value gives its time it opened; the other panics or falls back
	await t.step("expectOpen and unwrapOpen", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Open";

		assertEquals(
			expectOpen(held, EXPECTATION),
			SINCE,
			"expectOpen should give an Open snapshot's opening time",
		);

		assertEquals(
			unwrapOpen(held),
			SINCE,
			"unwrapOpen should give an Open snapshot's opening time",
		);

		assertThrows(
			() => expectOpen(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectOpen on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapOpen(other),
			Panic,
			"BreakerState unwrapOpen failed!",
			"unwrapOpen on another kind should panic",
		);
	});
	await t.step("unwrapOpenOr and unwrapOpenOrElse", () => {
		const fallback = 0 as const;

		assertEquals(
			unwrapOpenOr(held, fallback),
			SINCE,
			"unwrapOpenOr should give an Open snapshot's own opening time",
		);

		assertEquals(
			unwrapOpenOr(other, fallback),
			fallback,
			"unwrapOpenOr should fall back on another kind",
		);

		assertEquals(
			unwrapOpenOrElse(held, () => fallback),
			SINCE,
			"unwrapOpenOrElse should give an Open snapshot's own opening time",
		);

		assertEquals(
			unwrapOpenOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the snapshot it replaces",
				);
				return fallback;
			}),
			fallback,
			"unwrapOpenOrElse should fall back on another kind",
		);
	});
});

Deno.test("the HalfOpen unwraps return its trials in flight, or panic or fall back otherwise", async (t) => {
	// Given: a HalfOpen value and another
	const held = HalfOpen(1);
	const other = Open(1_000);

	// When: each is unwrapped

	// Then: the HalfOpen value gives its trials in flight; the other panics or falls back
	await t.step("expectHalfOpen and unwrapHalfOpen", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be HalfOpen";

		assertEquals(
			expectHalfOpen(held, EXPECTATION),
			1,
			"expectHalfOpen should give a HalfOpen snapshot's trials",
		);

		assertEquals(
			unwrapHalfOpen(held),
			1,
			"unwrapHalfOpen should give a HalfOpen snapshot's trials",
		);

		assertThrows(
			() => expectHalfOpen(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectHalfOpen on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapHalfOpen(other),
			Panic,
			"BreakerState unwrapHalfOpen failed!",
			"unwrapHalfOpen on another kind should panic",
		);
	});
	await t.step("unwrapHalfOpenOr and unwrapHalfOpenOrElse", () => {
		const fallback = 0 as const;

		assertEquals(
			unwrapHalfOpenOr(held, fallback),
			1,
			"unwrapHalfOpenOr should give a HalfOpen snapshot's own trials",
		);

		assertEquals(
			unwrapHalfOpenOr(other, fallback),
			fallback,
			"unwrapHalfOpenOr should fall back on another kind",
		);

		assertEquals(
			unwrapHalfOpenOrElse(held, () => fallback),
			1,
			"unwrapHalfOpenOrElse should give a HalfOpen snapshot's own trials",
		);

		assertEquals(
			unwrapHalfOpenOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the snapshot it replaces",
				);
				return fallback;
			}),
			fallback,
			"unwrapHalfOpenOrElse should fall back on another kind",
		);
	});
});

Deno.test("a failed unwrap's cause is an enum/UnexpectedVariant issue holding the state and its payload", () => {
	/** When the breaker opened, by its clock. */
	const SINCE = 1_000;

	/** The caller's expectation, which the panic should carry. */
	const EXPECTATION = "must be Closed";

	// Given: an Open state
	const open = Open(SINCE);

	// When: it is expected to be Closed
	const thrown = assertThrows(
		() => expectClosed(open, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectClosed on an Open state should panic with the expectation",
	);

	// Then: the cause is enum's issue, naming the kind expected and holding the state
	const issue = readIssue(thrown.cause);

	assert(issue !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(issue),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(issue),
		{ expected: ["Closed"], actual: open, cause: SINCE },
		"the issue should hold the kind expected, the state, and its payload as the cause",
	);
});

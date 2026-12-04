/**
 * How a value is got out of a memo: `expect…` and `unwrap…` return what a
 * `Value` or `Poisoned` memo holds and panic on any other, and `unwrap…Or`
 * and `unwrap…OrElse` fall back instead.
 */

import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { type Memo, Poisoned, Unset, Value } from "./core.ts";
import {
	expectPoisoned,
	expectValue,
	unwrapPoisoned,
	unwrapPoisonedOr,
	unwrapPoisonedOrElse,
	unwrapValue,
	unwrapValueOr,
	unwrapValueOrElse,
} from "./unwrap.ts";

/** The code of the issue every failed unwrap panics with, from enum's assert guards. */
const UNEXPECTED_VARIANT = "enum/UnexpectedVariant";

Deno.test("the Value unwraps return its value, or panic or fall back otherwise", async (t) => {
	// Given: a memo holding a value and an unset one
	/** What the computation returned. */
	const VALUE = 42;

	/** The value to fall back on. */
	const FALLBACK = 0;

	const held: Memo<number> = Value(VALUE);
	const other: Memo<number> = Unset();

	// When: each is unwrapped

	// Then: the Value memo gives its value; the other panics or falls back
	await t.step("expectValue and unwrapValue", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Value";

		assertEquals(
			expectValue(held, EXPECTATION),
			VALUE,
			"expectValue should give a Value memo's value",
		);

		assertEquals(
			unwrapValue(held),
			VALUE,
			"unwrapValue should give a Value memo's value",
		);

		const panic = assertThrows(
			() => expectValue(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectValue on another kind should panic with the expectation",
		);

		const cause = readIssue(panic.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			code(cause),
			UNEXPECTED_VARIANT,
			"the issue's code should say the variant was unexpected",
		);

		assertEquals(
			value(cause),
			{ expected: ["Value"], actual: other },
			"the issue should hold the kind expected and the memo it was called on",
		);

		assertThrows(
			() => unwrapValue(other),
			Panic,
			"Memo unwrapValue failed!",
			"unwrapValue on another kind should panic",
		);
	});
	await t.step("unwrapValueOr and unwrapValueOrElse", () => {
		assertEquals(
			unwrapValueOr(held, FALLBACK),
			VALUE,
			"unwrapValueOr should give a Value memo's own value",
		);

		assertEquals(
			unwrapValueOr(other, FALLBACK),
			FALLBACK,
			"unwrapValueOr should fall back on another kind",
		);

		assertEquals(
			unwrapValueOrElse(held, () => FALLBACK),
			VALUE,
			"unwrapValueOrElse should give a Value memo's own value",
		);

		assertEquals(
			unwrapValueOrElse(other, (memo) => (memo === other ? FALLBACK : -1)),
			FALLBACK,
			"unwrapValueOrElse should compute the fallback from the memo",
		);
	});
});

Deno.test("the Poisoned unwraps return its payload, or panic or fall back otherwise", async (t) => {
	// Given: a poisoned memo and one holding a value
	/** What the computation threw. */
	const PAYLOAD = "mapping bug";

	/** The payload to fall back on. */
	const FALLBACK = "no payload";

	/** What the other memo holds, which a failed unwrap's issue carries as its cause. */
	const OTHER_VALUE = 1;

	const poisoned: Memo<number> = Poisoned(PAYLOAD);
	const other: Memo<number> = Value(OTHER_VALUE);

	// When: each is unwrapped

	// Then: the Poisoned memo gives its payload; the other panics or falls back
	await t.step("expectPoisoned and unwrapPoisoned", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Poisoned";

		assertEquals(
			expectPoisoned(poisoned, EXPECTATION),
			PAYLOAD,
			"expectPoisoned should give a Poisoned memo's payload",
		);

		assertEquals(
			unwrapPoisoned(poisoned),
			PAYLOAD,
			"unwrapPoisoned should give a Poisoned memo's payload",
		);

		const panic = assertThrows(
			() => expectPoisoned(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectPoisoned on another kind should panic with the expectation",
		);

		const cause = readIssue(panic.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			code(cause),
			UNEXPECTED_VARIANT,
			"the issue's code should say the variant was unexpected",
		);

		assertEquals(
			value(cause),
			{ expected: ["Poisoned"], actual: other, cause: OTHER_VALUE },
			"the issue should hold the kind expected, the memo, and its value as the cause",
		);

		assertThrows(
			() => unwrapPoisoned(other),
			Panic,
			"Memo unwrapPoisoned failed!",
			"unwrapPoisoned on another kind should panic",
		);
	});
	await t.step("unwrapPoisonedOr and unwrapPoisonedOrElse", () => {
		assertEquals(
			unwrapPoisonedOr(poisoned, FALLBACK),
			PAYLOAD,
			"unwrapPoisonedOr should give a Poisoned memo's own payload",
		);

		assertEquals(
			unwrapPoisonedOr(other, FALLBACK),
			FALLBACK,
			"unwrapPoisonedOr should fall back on another kind",
		);

		assertEquals(
			unwrapPoisonedOrElse(poisoned, () => FALLBACK),
			PAYLOAD,
			"unwrapPoisonedOrElse should give a Poisoned memo's own payload",
		);

		assertEquals(
			unwrapPoisonedOrElse(other, (memo) => {
				return memo === other ? FALLBACK : undefined;
			}),
			FALLBACK,
			"unwrapPoisonedOrElse should compute the fallback from the memo",
		);
	});
});

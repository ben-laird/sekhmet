/**
 * How the `Registration` unwraps read one kind's value: they give it for their
 * own kind, and for another kind panic (`expect…`, `unwrap…`) or fall back
 * (`unwrap…Or`, `unwrap…OrElse`).
 */

import { Ok } from "@sekhmet/enum/result/mini";
import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini";
import { resolved } from "@sekhmet/vow/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { AfterEnd, DuringEnd, Registered, type Registration } from "./core.ts";
import {
	expectAfterEnd,
	expectRegistered,
	unwrapAfterEnd,
	unwrapAfterEndOr,
	unwrapAfterEndOrElse,
	unwrapRegistered,
	unwrapRegisteredOr,
	unwrapRegisteredOrElse,
} from "./unwrap.ts";

/** Removes the cleanup, as a lifetime's would. */
const UNREGISTER = () => true;

/** A cleanup's run that went cleanly. */
const RAN = resolved(Ok<void, Panic<unknown>>(undefined));

Deno.test("the Registered unwraps return the function that unregisters it, or panic or fall back otherwise", async (t) => {
	/** A stand-in that removes nothing. */
	const FALLBACK = () => false;

	// Given: a Registered registration and another
	const held: Registration = Registered(UNREGISTER);
	const other: Registration = DuringEnd();

	// When: each is unwrapped

	// Then: the Registered registration gives the function that unregisters it; the other panics or falls back
	await t.step("expectRegistered and unwrapRegistered", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Registered";

		assertEquals(
			expectRegistered(held, EXPECTATION),
			UNREGISTER,
			"expectRegistered should give a Registered registration's unregister",
		);

		assertEquals(
			unwrapRegistered(held),
			UNREGISTER,
			"unwrapRegistered should give a Registered registration's unregister",
		);

		assertThrows(
			() => expectRegistered(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectRegistered on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapRegistered(other),
			Panic,
			"Registration unwrapRegistered failed!",
			"unwrapRegistered on another kind should panic",
		);
	});

	await t.step("unwrapRegisteredOr and unwrapRegisteredOrElse", () => {
		assertEquals(
			unwrapRegisteredOr(held, FALLBACK),
			UNREGISTER,
			"unwrapRegisteredOr should give a Registered registration's own unregister",
		);

		assertEquals(
			unwrapRegisteredOr(other, FALLBACK),
			FALLBACK,
			"unwrapRegisteredOr should fall back on another kind",
		);

		assertEquals(
			unwrapRegisteredOrElse(held, () => FALLBACK),
			UNREGISTER,
			"unwrapRegisteredOrElse should give a Registered registration's own unregister",
		);

		assertEquals(
			unwrapRegisteredOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the registration it replaces",
				);
				return FALLBACK;
			}),
			FALLBACK,
			"unwrapRegisteredOrElse should fall back on another kind",
		);
	});
});

Deno.test("the AfterEnd unwraps return how the cleanup's run went, or panic or fall back otherwise", async (t) => {
	/** A stand-in run, for a registration that isn't `AfterEnd`. */
	const FALLBACK = resolved(Ok<void, Panic<unknown>>(undefined));

	// Given: an AfterEnd registration and another
	const held: Registration = AfterEnd(RAN);
	const other: Registration = Registered(UNREGISTER);

	// When: each is unwrapped

	// Then: the AfterEnd registration gives how the cleanup's run went; the other panics or falls back
	await t.step("expectAfterEnd and unwrapAfterEnd", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be AfterEnd";

		assertEquals(
			expectAfterEnd(held, EXPECTATION),
			RAN,
			"expectAfterEnd should give an AfterEnd registration's ran",
		);

		assertEquals(
			unwrapAfterEnd(held),
			RAN,
			"unwrapAfterEnd should give an AfterEnd registration's ran",
		);

		assertThrows(
			() => expectAfterEnd(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectAfterEnd on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapAfterEnd(other),
			Panic,
			"Registration unwrapAfterEnd failed!",
			"unwrapAfterEnd on another kind should panic",
		);
	});

	await t.step("unwrapAfterEndOr and unwrapAfterEndOrElse", () => {
		assertEquals(
			unwrapAfterEndOr(held, FALLBACK),
			RAN,
			"unwrapAfterEndOr should give an AfterEnd registration's own ran",
		);

		assertEquals(
			unwrapAfterEndOr(other, FALLBACK),
			FALLBACK,
			"unwrapAfterEndOr should fall back on another kind",
		);

		assertEquals(
			unwrapAfterEndOrElse(held, () => FALLBACK),
			RAN,
			"unwrapAfterEndOrElse should give an AfterEnd registration's own ran",
		);

		assertEquals(
			unwrapAfterEndOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the registration it replaces",
				);
				return FALLBACK;
			}),
			FALLBACK,
			"unwrapAfterEndOrElse should fall back on another kind",
		);
	});
});

Deno.test("a failed Registration unwrap panics with an enum/UnexpectedVariant issue holding the registration", () => {
	// Given: a registration made while its lifetime was ending, which holds nothing
	const registration: Registration = DuringEnd();

	// When: it is unwrapped as Registered
	const thrown = assertThrows(
		() => unwrapRegistered(registration),
		Panic,
		"Registration unwrapRegistered failed!",
		"unwrapRegistered on DuringEnd should panic",
	);

	// Then: the cause is enum's issue, holding the kind expected and the registration, with no payload as cause
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(cause),
		{ expected: ["Registered"], actual: registration },
		"the issue should hold the kind expected and the registration",
	);
});

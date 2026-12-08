import { Enum, type Split, union } from "@sekhmet/enum/core/mini";
import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/primordials/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import type { Spec } from "@/src/spec.ts";
import { Refused, Stale, Unhandled } from "./core.ts";
import {
	expectRefused,
	expectStale,
	expectUnhandled,
	unwrapRefused,
	unwrapRefusedOr,
	unwrapRefusedOrElse,
	unwrapStale,
	unwrapStaleOr,
	unwrapStaleOrElse,
	unwrapUnhandled,
	unwrapUnhandledOr,
	unwrapUnhandledOrElse,
} from "./unwrap.ts";

type Lamp = Spec<
	Split<{ On: []; Off: [] }>,
	Split<{ toggle: [] }>,
	{ On: "toggle"; Off: "toggle" },
	"burnt out"
>;
const state = new Enum<Lamp["state"]>("Off");
const event = new Enum<Lamp["event"]>("toggle");

Deno.test("the Unhandled unwraps return its unhandled event, or panic or fall back otherwise", async (t) => {
	// Given: an Unhandled value and another
	const held = Unhandled<Lamp>({ state, event });
	const other = Refused<Lamp>({ state, event, refusal: "burnt out" });

	// When: each is unwrapped

	// Then: the Unhandled value gives its unhandled event; the other panics or falls back
	await t.step("expectUnhandled and unwrapUnhandled", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Unhandled";

		assertEquals(
			expectUnhandled(held, EXPECTATION),
			{ state, event },
			"expectUnhandled should give an Unhandled rejection's state and event",
		);

		assertEquals(
			unwrapUnhandled(held),
			{ state, event },
			"unwrapUnhandled should give an Unhandled rejection's state and event",
		);

		assertThrows(
			() => expectUnhandled(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectUnhandled on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapUnhandled(other),
			Panic,
			"Rejection unwrapUnhandled failed!",
			"unwrapUnhandled on another kind should panic",
		);
	});
	await t.step("unwrapUnhandledOr and unwrapUnhandledOrElse", () => {
		const fallback = { state, event } as const;

		assertEquals(
			unwrapUnhandledOr(held, fallback),
			{ state, event },
			"unwrapUnhandledOr should give an Unhandled rejection's own value",
		);

		assertEquals(
			unwrapUnhandledOr(other, fallback),
			fallback,
			"unwrapUnhandledOr should fall back on another kind",
		);

		assertEquals(
			unwrapUnhandledOrElse(held, () => fallback),
			{ state, event },
			"unwrapUnhandledOrElse should give an Unhandled rejection's own value",
		);

		assertEquals(
			unwrapUnhandledOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the rejection itself",
				);
				return fallback;
			}),
			fallback,
			"unwrapUnhandledOrElse should fall back on another kind",
		);
	});
});

Deno.test("the Refused unwraps return its refused event, or panic or fall back otherwise", async (t) => {
	// Given: a Refused value and another
	/** Why the lamp refused. */
	const REFUSAL = "burnt out";

	const held = Refused<Lamp>({ state, event, refusal: REFUSAL });
	const other = Unhandled<Lamp>({ state, event });

	// When: each is unwrapped

	// Then: the Refused value gives its refused event; the other panics or falls back
	await t.step("expectRefused and unwrapRefused", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Refused";

		assertEquals(
			expectRefused(held, EXPECTATION),
			{
				state,
				event,
				refusal: REFUSAL,
			},
			"expectRefused should give a Refused rejection's state, event and refusal",
		);

		assertEquals(
			unwrapRefused(held),
			{ state, event, refusal: REFUSAL },
			"unwrapRefused should give a Refused rejection's state, event and refusal",
		);

		assertThrows(
			() => expectRefused(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectRefused on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapRefused(other),
			Panic,
			"Rejection unwrapRefused failed!",
			"unwrapRefused on another kind should panic",
		);
	});
	await t.step("unwrapRefusedOr and unwrapRefusedOrElse", () => {
		const fallback = { state, event, refusal: REFUSAL } as const;

		assertEquals(
			unwrapRefusedOr(held, fallback),
			{
				state,
				event,
				refusal: REFUSAL,
			},
			"unwrapRefusedOr should give a Refused rejection's own value",
		);

		assertEquals(
			unwrapRefusedOr(other, fallback),
			fallback,
			"unwrapRefusedOr should fall back on another kind",
		);

		assertEquals(
			unwrapRefusedOrElse(held, () => fallback),
			{ state, event, refusal: REFUSAL },
			"unwrapRefusedOrElse should give a Refused rejection's own value",
		);

		assertEquals(
			unwrapRefusedOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the rejection itself",
				);
				return fallback;
			}),
			fallback,
			"unwrapRefusedOrElse should fall back on another kind",
		);
	});
});

Deno.test("the Stale unwraps return its stale event, or panic or fall back otherwise", async (t) => {
	// Given: a Stale value and another
	const held = Stale<Lamp>({ expected: new Enum("On"), state, event });
	const other = Unhandled<Lamp>({ state, event });

	// When: each is unwrapped

	// Then: the Stale value gives its stale event; the other panics or falls back
	await t.step("expectStale and unwrapStale", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Stale";

		assertEquals(
			expectStale(held, EXPECTATION),
			union(held),
			"expectStale should give what a Stale rejection names",
		);

		assertEquals(
			unwrapStale(held),
			union(held),
			"unwrapStale should give what a Stale rejection names",
		);

		assertThrows(
			() => expectStale(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectStale on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapStale(other),
			Panic,
			"Rejection unwrapStale failed!",
			"unwrapStale on another kind should panic",
		);
	});
	await t.step("unwrapStaleOr and unwrapStaleOrElse", () => {
		const fallback = { expected: state, state, event } as const;

		assertEquals(
			unwrapStaleOr(held, fallback),
			union(held),
			"unwrapStaleOr should give a Stale rejection's own value",
		);

		assertEquals(
			unwrapStaleOr(other, fallback),
			fallback,
			"unwrapStaleOr should fall back on another kind",
		);

		assertEquals(
			unwrapStaleOrElse(held, () => fallback),
			union(held),
			"unwrapStaleOrElse should give a Stale rejection's own value",
		);

		assertEquals(
			unwrapStaleOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the rejection itself",
				);
				return fallback;
			}),
			fallback,
			"unwrapStaleOrElse should fall back on another kind",
		);
	});
});

Deno.test("a failed unwrap's cause is an enum/UnexpectedVariant issue holding the rejection and its payload", () => {
	/** The caller's expectation, which the panic should carry. */
	const EXPECTATION = "must be Refused";

	// Given: an Unhandled rejection
	const unhandled = Unhandled<Lamp>({ state, event });

	// When: it is expected to be Refused
	const thrown = assertThrows(
		() => expectRefused(unhandled, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectRefused on an Unhandled rejection should panic with the expectation",
	);

	// Then: the cause is enum's issue, naming the kind expected and holding the rejection
	const issue = readIssue(thrown.cause);

	assert(issue !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(issue),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(issue),
		{ expected: ["Refused"], actual: unhandled, cause: { state, event } },
		"the issue should hold the kind expected, the rejection, and its payload as the cause",
	);
});

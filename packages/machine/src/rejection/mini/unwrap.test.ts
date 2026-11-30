import { Enum, type Split, union } from "@sekhmet/enum/core/mini";
import { assertEquals, assertThrows } from "@std/assert";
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
		assertEquals(expectUnhandled(held, "must be Unhandled"), { state, event });

		assertEquals(unwrapUnhandled(held), { state, event });

		assertThrows(
			() => expectUnhandled(other, "must be Unhandled"),
			Error,
			"must be Unhandled",
		);

		assertThrows(
			() => unwrapUnhandled(other),
			Error,
			"Rejection unwrapUnhandled failed!",
		);
	});
	await t.step("unwrapUnhandledOr and unwrapUnhandledOrElse", () => {
		const fallback = { state, event } as const;

		assertEquals(unwrapUnhandledOr(held, fallback), { state, event });

		assertEquals(unwrapUnhandledOr(other, fallback), fallback);

		assertEquals(
			unwrapUnhandledOrElse(held, () => fallback),
			{ state, event },
		);

		assertEquals(
			unwrapUnhandledOrElse(other, (value) => {
				assertEquals(value, other);
				return fallback;
			}),
			fallback,
		);
	});
});

Deno.test("the Refused unwraps return its refused event, or panic or fall back otherwise", async (t) => {
	// Given: a Refused value and another
	const held = Refused<Lamp>({ state, event, refusal: "burnt out" });
	const other = Unhandled<Lamp>({ state, event });

	// When: each is unwrapped

	// Then: the Refused value gives its refused event; the other panics or falls back
	await t.step("expectRefused and unwrapRefused", () => {
		assertEquals(expectRefused(held, "must be Refused"), {
			state,
			event,
			refusal: "burnt out",
		});

		assertEquals(unwrapRefused(held), { state, event, refusal: "burnt out" });

		assertThrows(
			() => expectRefused(other, "must be Refused"),
			Error,
			"must be Refused",
		);

		assertThrows(
			() => unwrapRefused(other),
			Error,
			"Rejection unwrapRefused failed!",
		);
	});
	await t.step("unwrapRefusedOr and unwrapRefusedOrElse", () => {
		const fallback = { state, event, refusal: "burnt out" } as const;

		assertEquals(unwrapRefusedOr(held, fallback), {
			state,
			event,
			refusal: "burnt out",
		});

		assertEquals(unwrapRefusedOr(other, fallback), fallback);

		assertEquals(
			unwrapRefusedOrElse(held, () => fallback),
			{ state, event, refusal: "burnt out" },
		);

		assertEquals(
			unwrapRefusedOrElse(other, (value) => {
				assertEquals(value, other);
				return fallback;
			}),
			fallback,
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
		assertEquals(expectStale(held, "must be Stale"), union(held));

		assertEquals(unwrapStale(held), union(held));

		assertThrows(
			() => expectStale(other, "must be Stale"),
			Error,
			"must be Stale",
		);

		assertThrows(
			() => unwrapStale(other),
			Error,
			"Rejection unwrapStale failed!",
		);
	});
	await t.step("unwrapStaleOr and unwrapStaleOrElse", () => {
		const fallback = { expected: state, state, event } as const;

		assertEquals(unwrapStaleOr(held, fallback), union(held));

		assertEquals(unwrapStaleOr(other, fallback), fallback);

		assertEquals(
			unwrapStaleOrElse(held, () => fallback),
			union(held),
		);

		assertEquals(
			unwrapStaleOrElse(other, (value) => {
				assertEquals(value, other);
				return fallback;
			}),
			fallback,
		);
	});
});

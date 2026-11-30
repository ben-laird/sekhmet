import { assertEquals, assertThrows } from "@std/assert";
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
	// Given: a Closed value and another
	const held = Closed({ failures: 2, era: 0 });
	const other = Open(1_000);

	// When: each is unwrapped

	// Then: the Closed value gives its count; the other panics or falls back
	await t.step("expectClosed and unwrapClosed", () => {
		assertEquals(expectClosed(held, "must be Closed"), { failures: 2, era: 0 });

		assertEquals(unwrapClosed(held), { failures: 2, era: 0 });

		assertThrows(
			() => expectClosed(other, "must be Closed"),
			Error,
			"must be Closed",
		);

		assertThrows(
			() => unwrapClosed(other),
			Error,
			"BreakerState unwrapClosed failed!",
		);
	});
	await t.step("unwrapClosedOr and unwrapClosedOrElse", () => {
		const fallback = { failures: 0, era: 0 } as const;

		assertEquals(unwrapClosedOr(held, fallback), { failures: 2, era: 0 });

		assertEquals(unwrapClosedOr(other, fallback), fallback);

		assertEquals(
			unwrapClosedOrElse(held, () => fallback),
			{ failures: 2, era: 0 },
		);

		assertEquals(
			unwrapClosedOrElse(other, (value) => {
				assertEquals(value, other);
				return fallback;
			}),
			fallback,
		);
	});
});

Deno.test("the Open unwraps return its time it opened, or panic or fall back otherwise", async (t) => {
	// Given: an Open value and another
	const held = Open(1_000);
	const other = HalfOpen(1);

	// When: each is unwrapped

	// Then: the Open value gives its time it opened; the other panics or falls back
	await t.step("expectOpen and unwrapOpen", () => {
		assertEquals(expectOpen(held, "must be Open"), 1_000);

		assertEquals(unwrapOpen(held), 1_000);

		assertThrows(
			() => expectOpen(other, "must be Open"),
			Error,
			"must be Open",
		);

		assertThrows(
			() => unwrapOpen(other),
			Error,
			"BreakerState unwrapOpen failed!",
		);
	});
	await t.step("unwrapOpenOr and unwrapOpenOrElse", () => {
		const fallback = 0 as const;

		assertEquals(unwrapOpenOr(held, fallback), 1_000);

		assertEquals(unwrapOpenOr(other, fallback), fallback);

		assertEquals(
			unwrapOpenOrElse(held, () => fallback),
			1_000,
		);

		assertEquals(
			unwrapOpenOrElse(other, (value) => {
				assertEquals(value, other);
				return fallback;
			}),
			fallback,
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
		assertEquals(expectHalfOpen(held, "must be HalfOpen"), 1);

		assertEquals(unwrapHalfOpen(held), 1);

		assertThrows(
			() => expectHalfOpen(other, "must be HalfOpen"),
			Error,
			"must be HalfOpen",
		);

		assertThrows(
			() => unwrapHalfOpen(other),
			Error,
			"BreakerState unwrapHalfOpen failed!",
		);
	});
	await t.step("unwrapHalfOpenOr and unwrapHalfOpenOrElse", () => {
		const fallback = 0 as const;

		assertEquals(unwrapHalfOpenOr(held, fallback), 1);

		assertEquals(unwrapHalfOpenOr(other, fallback), fallback);

		assertEquals(
			unwrapHalfOpenOrElse(held, () => fallback),
			1,
		);

		assertEquals(
			unwrapHalfOpenOrElse(other, (value) => {
				assertEquals(value, other);
				return fallback;
			}),
			fallback,
		);
	});
});

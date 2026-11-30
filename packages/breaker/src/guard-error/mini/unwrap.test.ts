import { assertEquals, assertThrows } from "@std/assert";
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
	// Given: a Failed value and another
	const held = Failed<string, string>("timeout");
	const other = Blocked<string, string>("open");

	// When: each is unwrapped

	// Then: the Failed value gives its error; the other panics or falls back
	await t.step("expectFailed and unwrapFailed", () => {
		assertEquals(expectFailed(held, "must be Failed"), "timeout");

		assertEquals(unwrapFailed(held), "timeout");

		assertThrows(
			() => expectFailed(other, "must be Failed"),
			Error,
			"must be Failed",
		);

		assertThrows(
			() => unwrapFailed(other),
			Error,
			"GuardError unwrapFailed failed!",
		);
	});
	await t.step("unwrapFailedOr and unwrapFailedOrElse", () => {
		const fallback = "none" as const;

		assertEquals(unwrapFailedOr(held, fallback), "timeout");

		assertEquals(unwrapFailedOr(other, fallback), fallback);

		assertEquals(
			unwrapFailedOrElse(held, () => fallback),
			"timeout",
		);

		assertEquals(
			unwrapFailedOrElse(other, (value) => {
				assertEquals(value, other);
				return fallback;
			}),
			fallback,
		);
	});
});

Deno.test("the Blocked unwraps return its details, or panic or fall back otherwise", async (t) => {
	// Given: a Blocked value and another
	const held = Blocked<string, string>("open");
	const other = Failed<string, string>("timeout");

	// When: each is unwrapped

	// Then: the Blocked value gives its details; the other panics or falls back
	await t.step("expectBlocked and unwrapBlocked", () => {
		assertEquals(expectBlocked(held, "must be Blocked"), "open");

		assertEquals(unwrapBlocked(held), "open");

		assertThrows(
			() => expectBlocked(other, "must be Blocked"),
			Error,
			"must be Blocked",
		);

		assertThrows(
			() => unwrapBlocked(other),
			Error,
			"GuardError unwrapBlocked failed!",
		);
	});
	await t.step("unwrapBlockedOr and unwrapBlockedOrElse", () => {
		const fallback = "none" as const;

		assertEquals(unwrapBlockedOr(held, fallback), "open");

		assertEquals(unwrapBlockedOr(other, fallback), fallback);

		assertEquals(
			unwrapBlockedOrElse(held, () => fallback),
			"open",
		);

		assertEquals(
			unwrapBlockedOrElse(other, (value) => {
				assertEquals(value, other);
				return fallback;
			}),
			fallback,
		);
	});
});

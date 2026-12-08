import { assertEquals, assertInstanceOf, assertNotEquals } from "@std/assert";
import { union, unionKinds } from "@/src/core/mini/exit.ts";
import { Active, Inactive, Latch } from "@/src/latch/mini/core.ts";

Deno.test("Active() builds the Active variant holding its value", () => {
	// Given: an active value
	const value = { on: true };

	// When: wrapping it with Active()
	const subject = Active(value);

	// Then: it is an Active Latch carrying the value
	assertInstanceOf(subject, Latch, "Active() should build a Latch");

	assertEquals(
		unionKinds(subject),
		"Active",
		"Active() should build the Active variant",
	);

	assertEquals(
		union(subject),
		value,
		"the Active latch should carry the value it was built with",
	);
});

Deno.test("Inactive() builds the Inactive variant holding its value", () => {
	// Given: an inactive value
	/** The value the latch holds while Inactive. */
	const INACTIVE_VALUE = "idle";

	// When: wrapping it with Inactive()
	const subject = Inactive(INACTIVE_VALUE);

	// Then: it is an Inactive Latch carrying the value
	assertInstanceOf(subject, Latch, "Inactive() should build a Latch");

	assertEquals(
		unionKinds(subject),
		"Inactive",
		"Inactive() should build the Inactive variant",
	);

	assertEquals(
		union(subject),
		INACTIVE_VALUE,
		"the Inactive latch should carry the value it was built with",
	);
});

Deno.test("Latches are equal by variant and payload", () => {
	// Given: latches built from equal and differing parts
	/** A payload both compared latches share. */
	const PAYLOAD = 1;

	/** A payload that differs from {@linkcode PAYLOAD}. */
	const OTHER_PAYLOAD = 2;

	// When: comparing them structurally

	// Then: only matching variant and payload are equal
	assertEquals(
		Active(PAYLOAD),
		Active(PAYLOAD),
		"two Active latches with equal payloads should be equal",
	);

	assertNotEquals(
		Active(PAYLOAD),
		Active(OTHER_PAYLOAD),
		"Active latches with different payloads should differ",
	);

	assertNotEquals(
		Active(PAYLOAD),
		Inactive(PAYLOAD),
		"an Active and an Inactive latch should differ even with equal payloads",
	);
});

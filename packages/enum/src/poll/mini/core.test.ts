import { assertEquals, assertInstanceOf, assertNotEquals } from "@std/assert";
import { union, unionKinds } from "@/src/core/mini/exit.ts";
import { Pending, Poll, Ready } from "@/src/poll/mini/core.ts";

Deno.test("Ready() builds the Ready variant holding the value", () => {
	// Given: a value
	const value = [1, 2];

	// When: wrapping it with Ready()
	const subject = Ready(value);

	// Then: it is a Ready Poll carrying the value
	assertInstanceOf(subject, Poll, "Ready() should build a Poll");

	assertEquals(unionKinds(subject), "Ready", "Ready() should build a Ready");

	assertEquals(union(subject), value, "a Ready should carry the wrapped value");
});

Deno.test("Pending() builds the payload-free Pending variant", () => {
	// Given: nothing

	// When: constructing Pending()
	const subject = Pending();

	// Then: it is a Pending Poll with no value
	assertInstanceOf(subject, Poll, "Pending() should build a Poll");

	assertEquals(
		unionKinds(subject),
		"Pending",
		"Pending() should build a Pending",
	);

	assertEquals(union(subject), undefined, "a Pending should carry no value");
});

Deno.test("Polls are equal by variant and payload", () => {
	// Given: polls built from equal and differing parts
	/** The payload the compared Readys share. */
	const PAYLOAD = 1;

	/** A payload different from {@linkcode PAYLOAD}. */
	const OTHER_PAYLOAD = 2;

	// When: comparing them structurally

	// Then: only matching variant and payload are equal
	assertEquals(
		Ready(PAYLOAD),
		Ready(PAYLOAD),
		"two Readys of the same payload should be equal",
	);

	assertEquals(Pending(), Pending(), "two Pendings should be equal");

	assertNotEquals(
		Ready(PAYLOAD),
		Ready(OTHER_PAYLOAD),
		"two Readys of different payloads should differ",
	);

	assertNotEquals<unknown>(
		Ready(undefined),
		Pending(),
		"a Ready of undefined should differ from a Pending",
	);
});

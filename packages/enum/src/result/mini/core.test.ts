import { assertEquals, assertInstanceOf, assertNotEquals } from "@std/assert";
import { Enum } from "@/src/core/mini/core.ts";
import { union, unionKinds } from "@/src/core/mini/exit.ts";
import { Err, Ok, Result } from "@/src/result/mini/core.ts";

Deno.test("Ok() builds the Ok variant holding the value", () => {
	// Given: a success value
	const value = { id: 1 };

	// When: wrapping it with Ok()
	const subject = Ok(value);

	// Then: it is an Ok Result carrying the value
	assertInstanceOf(subject, Result, "Ok() should build a Result");

	assertInstanceOf(subject, Enum, "an Ok Result should be an Enum");

	assertEquals(unionKinds(subject), "Ok", "Ok() should build the Ok variant");

	assertEquals(
		union(subject),
		value,
		"the Ok variant should carry the wrapped value",
	);
});

Deno.test("Err() builds the Err variant holding the error", () => {
	// Given: an error value
	const error = new Error("nope");

	// When: wrapping it with Err()
	const subject = Err(error);

	// Then: it is an Err Result carrying the error
	assertInstanceOf(subject, Result, "Err() should build a Result");

	assertEquals(
		unionKinds(subject),
		"Err",
		"Err() should build the Err variant",
	);

	assertEquals(
		union(subject),
		error,
		"the Err variant should carry the wrapped error",
	);
});

Deno.test("Results are equal by variant and payload", () => {
	// Given: Results built from equal and differing parts
	/** The payload the compared Results share. */
	const PAYLOAD = 1;

	/** A payload different from {@linkcode PAYLOAD}. */
	const OTHER_PAYLOAD = 2;

	const same = [Ok(PAYLOAD), Ok(PAYLOAD)];
	const differentValue = [Ok(PAYLOAD), Ok(OTHER_PAYLOAD)];
	const differentKind = [Ok(PAYLOAD), Err(PAYLOAD)];

	// When: comparing them structurally

	// Then: only matching variant and payload are equal
	assertEquals(
		same[0],
		same[1],
		"Results with the same variant and payload should be equal",
	);

	assertNotEquals(
		differentValue[0],
		differentValue[1],
		"Oks with different payloads should not be equal",
	);

	assertNotEquals(
		differentKind[0],
		differentKind[1],
		"an Ok and an Err with the same payload should not be equal",
	);
});

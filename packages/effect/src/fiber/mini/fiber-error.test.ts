import { union, unionKinds } from "@sekhmet/enum/core/mini/exit";
import { assertEquals, assertInstanceOf, assertNotEquals } from "@std/assert";
import {
	Cancelled,
	Failed,
	FiberError,
	Panicked,
} from "@/src/fiber/mini/fiber-error.ts";

Deno.test("Failed() carries the typed error", () => {
	// Given: a typed error
	const error = { code: 404 };

	// When: building a Failed fiber error
	const subject = Failed(error);

	// Then: it is a Failed FiberError carrying the error
	assertInstanceOf(subject, FiberError, "Failed() should build a FiberError");

	assertEquals(
		unionKinds(subject),
		"Failed",
		"Failed() should build the Failed variant",
	);

	assertEquals(
		union(subject),
		error,
		"a Failed fiber error should carry its typed error",
	);
});

Deno.test("Cancelled() carries no payload", () => {
	// Given: nothing

	// When: building a Cancelled fiber error
	const subject = Cancelled();

	// Then: it is a payload-free Cancelled FiberError
	assertInstanceOf(
		subject,
		FiberError,
		"Cancelled() should build a FiberError",
	);

	assertEquals(
		unionKinds(subject),
		"Cancelled",
		"Cancelled() should build the Cancelled variant",
	);

	assertEquals(
		union(subject),
		undefined,
		"a Cancelled fiber error should carry no payload",
	);
});

Deno.test("Panicked() carries the untyped exception", () => {
	// Given: a thrown exception
	const exception = new TypeError("boom");

	// When: building a Panicked fiber error
	const subject = Panicked(exception);

	// Then: it is a Panicked FiberError carrying the exception
	assertInstanceOf(subject, FiberError, "Panicked() should build a FiberError");

	assertEquals(
		unionKinds(subject),
		"Panicked",
		"Panicked() should build the Panicked variant",
	);

	assertEquals(
		union(subject),
		exception,
		"a Panicked fiber error should carry the exception",
	);
});

Deno.test("FiberErrors are equal by variant and payload", () => {
	// Given: errors built from equal and differing parts
	/** A payload shared by the compared errors. */
	const PAYLOAD = "e";

	// When: comparing them structurally

	// Then: only matching variant and payload are equal
	assertEquals(
		Failed(PAYLOAD),
		Failed(PAYLOAD),
		"two Failed errors with equal payloads should be equal",
	);

	assertEquals(
		Cancelled(),
		Cancelled(),
		"two Cancelled errors should be equal",
	);

	assertNotEquals(
		Failed(PAYLOAD),
		Panicked(PAYLOAD),
		"errors of different variants should differ, even with equal payloads",
	);

	assertNotEquals<FiberError<undefined>>(
		Failed(undefined),
		Cancelled(),
		"a Failed error with no payload should still differ from Cancelled",
	);
});

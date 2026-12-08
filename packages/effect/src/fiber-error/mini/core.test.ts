/**
 * How the `FiberError` constructors build each kind of fiber error: one constructor
 * per variant, each holding its payload, and equal by variant and payload.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertInstanceOf, assertNotEquals } from "@std/assert";
import { Cancelled, Failed, FiberError, Panicked } from "./core.ts";

Deno.test("each constructor builds its variant of FiberError", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** What the effect threw. */
	const EXCEPTION: unknown = new Error("boom");

	// Given: one fiber error of each kind
	const values: FiberError<string>[] = [
		Failed(ERROR),
		Cancelled(),
		Panicked(EXCEPTION),
	];

	// When: each is read as an enum
	const read = values.map((value) => {
		return [unionKinds(value), union(value)];
	});

	// Then: each is a FiberError and an Enum, with its kind and payload
	for (const value of values) {
		assertInstanceOf(
			value,
			FiberError,
			"each constructor should build a FiberError",
		);

		assertInstanceOf(value, Enum, "a FiberError should be an Enum");
	}

	assertEquals(
		read,
		[
			["Failed", ERROR],
			["Cancelled", undefined],
			["Panicked", EXCEPTION],
		],
		"each constructor should build its own kind, holding its payload",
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

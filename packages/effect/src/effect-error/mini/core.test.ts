/**
 * How the `EffectError` constructors build each kind of effect error: one constructor
 * per variant, each holding its payload.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { EffectError, ExceptionOccurred, Failed } from "./core.ts";

Deno.test("each constructor builds its variant of EffectError", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** What a callback threw. */
	const EXCEPTION: unknown = new Error("boom");

	// Given: one effect error of each kind
	const values: EffectError<string>[] = [
		Failed(ERROR),
		ExceptionOccurred(EXCEPTION),
	];

	// When: each is read as an enum
	const read = values.map((value) => {
		return [unionKinds(value), union(value)];
	});

	// Then: each is an EffectError and an Enum, with its kind and payload
	for (const value of values) {
		assertInstanceOf(
			value,
			EffectError,
			"each constructor should build an EffectError",
		);

		assertInstanceOf(value, Enum, "an EffectError should be an Enum");
	}

	assertEquals(
		read,
		[
			["Failed", ERROR],
			["ExceptionOccurred", EXCEPTION],
		],
		"each constructor should build its own kind, holding its payload",
	);
});

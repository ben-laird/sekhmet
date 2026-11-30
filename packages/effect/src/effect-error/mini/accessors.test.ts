/**
 * How the `EffectError` accessors read what one kind holds: each is `Some`
 * for its own kind and `None` for the others.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import { exceptionOccurred, failed } from "./accessors.ts";
import { type EffectError, ExceptionOccurred, Failed } from "./core.ts";

Deno.test("failed is Some for Failed only", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** What a callback threw. */
	const EXCEPTION: unknown = new Error("boom");

	// Given: a Failed effect error and another kind
	const held: EffectError<string> = Failed(ERROR);
	const other: EffectError<string> = ExceptionOccurred(EXCEPTION);

	// When: each is read for the typed error
	const some = failed(held);
	const none = failed(other);

	// Then: only the Failed value has it
	assertEquals(
		unwrap(some),
		ERROR,
		"a Failed effect error should give the typed error",
	);

	assert(isNone(none), "a ExceptionOccurred effect error should give None");
});

Deno.test("exceptionOccurred is Some for ExceptionOccurred only", () => {
	/** What a callback threw. */
	const EXCEPTION: unknown = new Error("boom");

	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: a ExceptionOccurred effect error and another kind
	const held: EffectError<string> = ExceptionOccurred(EXCEPTION);
	const other: EffectError<string> = Failed(ERROR);

	// When: each is read for the thrown exception
	const some = exceptionOccurred(held);
	const none = exceptionOccurred(other);

	// Then: only the ExceptionOccurred value has it
	assertEquals(
		unwrap(some),
		EXCEPTION,
		"a ExceptionOccurred effect error should give the thrown exception",
	);

	assert(isNone(none), "a Failed effect error should give None");
});

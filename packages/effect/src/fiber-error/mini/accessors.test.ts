/**
 * How the `FiberError` accessors read what one kind holds: each is `Some`
 * for its own kind and `None` for the others.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import { failed, panicked } from "./accessors.ts";
import { Cancelled, Failed, type FiberError, Panicked } from "./core.ts";

Deno.test("failed is Some for Failed only", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: a Failed fiber error and another kind
	const held: FiberError<string> = Failed(ERROR);
	const other: FiberError<string> = Cancelled();

	// When: each is read for the typed error
	const some = failed(held);
	const none = failed(other);

	// Then: only the Failed value has it
	assertEquals(
		unwrap(some),
		ERROR,
		"a Failed fiber error should give the typed error",
	);

	assert(isNone(none), "a Cancelled fiber error should give None");
});

Deno.test("panicked is Some for Panicked only", () => {
	/** What the effect threw. */
	const EXCEPTION: unknown = new Error("boom");

	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: a Panicked fiber error and another kind
	const held: FiberError<string> = Panicked(EXCEPTION);
	const other: FiberError<string> = Failed(ERROR);

	// When: each is read for the thrown exception
	const some = panicked(held);
	const none = panicked(other);

	// Then: only the Panicked value has it
	assertEquals(
		unwrap(some),
		EXCEPTION,
		"a Panicked fiber error should give the thrown exception",
	);

	assert(isNone(none), "a Failed fiber error should give None");
});

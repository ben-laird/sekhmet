/**
 * How a `SetupEnd`'s accessors read what one kind holds: each is
 * `Some` for its own kind and `None` for the others.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assert, assertEquals } from "@std/assert";
import { cause, panic } from "./accessors.ts";
import { Ended, InitPanicked } from "./core.ts";

/** The panic `init` panicked with. */
const FAILURE = new Panic({ message: "handshake failed", cause: null });

Deno.test("cause is Some for Ended only", () => {
	/** The cause the resource's lifetime ended with. */
	const CAUSE = "done";

	// Given: an Ended setup end and another
	const held = Ended(CAUSE);
	const other = InitPanicked(FAILURE);

	// When: each is read for the cause the resource's lifetime ended with
	const some = cause(held);
	const none = cause(other);

	// Then: only the Ended setup end has it
	assertEquals(
		unwrap(some),
		CAUSE,
		"an Ended setup end should give the cause the resource's lifetime ended with",
	);

	assert(isNone(none), "an InitPanicked setup end should give None");
});

Deno.test("panic is Some for InitPanicked only", () => {
	// Given: an InitPanicked setup end and another
	const held = InitPanicked(FAILURE);
	const other = Ended("done");

	// When: each is read for the panic `init` panicked with
	const some = panic(held);
	const none = panic(other);

	// Then: only the InitPanicked setup end has it
	assertEquals(
		unwrap(some),
		FAILURE,
		"an InitPanicked setup end should give the panic `init` panicked with",
	);

	assert(isNone(none), "an Ended setup end should give None");
});

/**
 * How a `SetupEnd`'s accessors read what one kind holds: each is
 * `Some` for its own kind and `None` for the others.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assert, assertEquals } from "@std/assert";
import { ended, initPanicked } from "./accessors.ts";
import { Ended, InitPanicked } from "./core.ts";

/**
 * The panic `init` panicked with, made per test: a `Panic` draws a random
 * id, which workerd forbids at module scope.
 */
function handshakeFailure(): Panic<unknown> {
	return new Panic({ message: "handshake failed", cause: null });
}

Deno.test("ended is Some for Ended only", () => {
	/** The panic `init` panicked with. */
	const FAILURE = handshakeFailure();

	/** The cause the resource's lifetime ended with. */
	const CAUSE = "done";

	// Given: an Ended setup end and another
	const held = Ended(CAUSE);
	const other = InitPanicked(FAILURE);

	// When: each is read for the cause the resource's lifetime ended with
	const some = ended(held);
	const none = ended(other);

	// Then: only the Ended setup end has it
	assertEquals(
		unwrap(some),
		CAUSE,
		"an Ended setup end should give the cause the resource's lifetime ended with",
	);

	assert(isNone(none), "an InitPanicked setup end should give None");
});

Deno.test("initPanicked is Some for InitPanicked only", () => {
	/** The panic `init` panicked with. */
	const FAILURE = handshakeFailure();

	// Given: an InitPanicked setup end and another
	const held = InitPanicked(FAILURE);
	const other = Ended("done");

	// When: each is read for the panic `init` panicked with
	const some = initPanicked(held);
	const none = initPanicked(other);

	// Then: only the InitPanicked setup end has it
	assertEquals(
		unwrap(some),
		FAILURE,
		"an InitPanicked setup end should give the panic `init` panicked with",
	);

	assert(isNone(none), "an Ended setup end should give None");
});

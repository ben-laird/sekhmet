/**
 * How a `Registration`'s accessors read what one kind holds: each is
 * `Some` for its own kind and `None` for the others.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import type { Panic } from "@sekhmet/panic/mini";
import { resolved } from "@sekhmet/vow/mini";
import { assert, assertEquals } from "@std/assert";
import { afterEnd, registered } from "./accessors.ts";
import { AfterEnd, DuringEnd, Registered } from "./core.ts";

/** Removes the cleanup, as a lifetime's would. */
const UNREGISTER = () => true;

/** A cleanup's run that went cleanly. */
const RAN = resolved(Ok<void, Panic<unknown>>(undefined));

Deno.test("registered is Some for Registered only", () => {
	// Given: a Registered registration and another
	const held = Registered(UNREGISTER);
	const other = DuringEnd();

	// When: each is read for the function that unregisters it
	const some = registered(held);
	const none = registered(other);

	// Then: only the Registered registration has it
	assertEquals(
		unwrap(some),
		UNREGISTER,
		"a Registered registration should give the function that unregisters it",
	);

	assert(isNone(none), "a DuringEnd registration should give None");
});

Deno.test("afterEnd is Some for AfterEnd only", () => {
	// Given: an AfterEnd registration and another
	const held = AfterEnd(RAN);
	const other = Registered(UNREGISTER);

	// When: each is read for how the cleanup's run went
	const some = afterEnd(held);
	const none = afterEnd(other);

	// Then: only the AfterEnd registration has it
	assertEquals(
		unwrap(some),
		RAN,
		"an AfterEnd registration should give how the cleanup's run went",
	);

	assert(isNone(none), "a Registered registration should give None");
});

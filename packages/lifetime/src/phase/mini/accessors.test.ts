/**
 * How a `Phase`'s accessors read what one kind holds: each is
 * `Some` for its own kind and `None` for the others.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { assert, assertEquals } from "@std/assert";
import { cause, report, value } from "./accessors.ts";
import { Alive, Ended, Ending } from "./core.ts";

Deno.test("value is Some for Alive only", () => {
	/** The value the lifetime holds: the port it serves on. */
	const PORT = 5432;

	// Given: an Alive phase and another
	const held = Alive(PORT);
	const other = Ending("shutdown");

	// When: each is read for the value it holds
	const some = value(held);
	const none = value(other);

	// Then: only the Alive phase has it
	assertEquals(
		unwrap(some),
		PORT,
		"an Alive phase should give the value it holds",
	);

	assert(isNone(none), "an Ending phase should give None");
});

Deno.test("cause is Some for Ending only", () => {
	/** The cause the lifetime ends with. */
	const CAUSE = "shutdown";

	// Given: an Ending phase and another
	const held = Ending(CAUSE);
	const other = Ended(Ok("done"));

	// When: each is read for the cause it is ending with
	const some = cause(held);
	const none = cause(other);

	// Then: only the Ending phase has it
	assertEquals(
		unwrap(some),
		CAUSE,
		"an Ending phase should give the cause it is ending with",
	);

	assert(isNone(none), "an Ended phase should give None");
});

Deno.test("report is Some for Ended only", () => {
	/** A clean end's report, holding its cause. */
	const REPORT = Ok("done");

	// Given: an Ended phase and another
	const held = Ended(REPORT);
	const other = Alive(5432);

	// When: each is read for the report its teardown ended with
	const some = report(held);
	const none = report(other);

	// Then: only the Ended phase has it
	assertEquals(
		unwrap(some),
		REPORT,
		"an Ended phase should give the report its teardown ended with",
	);

	assert(isNone(none), "an Alive phase should give None");
});

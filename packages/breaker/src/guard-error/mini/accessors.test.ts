/**
 * How a `GuardError`'s accessors read what one kind holds: `error` is
 * `Some` for a call that failed on its own, `details` for a call the
 * breaker blocked.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import { details, error } from "./accessors.ts";
import { Blocked, Failed } from "./core.ts";

Deno.test("error is Some for Failed only", () => {
	/** The guarded call's own error. */
	const ERROR = "timeout";

	// Given: a Failed value and another
	const held = Failed<string, string>(ERROR);
	const other = Blocked<string, string>("open");

	// When: each is read for its error
	const some = error(held);
	const none = error(other);

	// Then: only the Failed value has it
	assertEquals(unwrap(some), ERROR, "a Failed error should give its error");

	assert(isNone(none), "a Blocked error should have no error");
});

Deno.test("details is Some for Blocked only", () => {
	/** Why the breaker blocked the call. */
	const DETAILS = "open";

	// Given: a Blocked value and another
	const held = Blocked<string, string>(DETAILS);
	const other = Failed<string, string>("timeout");

	// When: each is read for its details
	const some = details(held);
	const none = details(other);

	// Then: only the Blocked value has it
	assertEquals(
		unwrap(some),
		DETAILS,
		"a Blocked error should give its details",
	);

	assert(isNone(none), "a Failed error should have no details");
});

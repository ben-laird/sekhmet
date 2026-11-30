/**
 * How a `BreakerEvent`'s accessor reads its admission: `Some` for a call's
 * result (a success or a failure) or a release, `None` for the others.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import { admission } from "./accessors.ts";
import { probe, release, success } from "./core.ts";

Deno.test("admission is Some for success, failure or release only", () => {
	/** A trial's admission, at generation 5. */
	const TRIAL = { through: "trial", generation: 5 } as const;

	/** A trial's admission, at generation 2, whose slot a release frees. */
	const RELEASED = { through: "trial", generation: 2 } as const;

	// Given: a success or failure value and another
	const held = success(TRIAL);
	const other = probe();

	// When: each is read for its admission
	const some = admission(held);
	const none = admission(other);

	// Then: only the success or failure value has it
	assertEquals(unwrap(some), TRIAL, "a success should give its admission");

	assert(isNone(none), "a probe should have no admission");

	assertEquals(
		unwrap(admission(release(RELEASED))),
		RELEASED,
		"a release should give the admission whose slot it frees",
	);
});

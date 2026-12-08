/**
 * How a `BreakerEvent`'s accessors read its admission: `success`, `failure`
 * and `release` are each `Some` for their own variant only, and `None` for
 * every other, `Probe` and `Trial` included.
 */

import { None, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { failure, release, success } from "./accessors.ts";
import {
	type BreakerEvent,
	Failure,
	Probe,
	Release,
	Success,
	Trial,
} from "./core.ts";

Deno.test("success, failure and release are each Some for their own variant only", () => {
	/** A trial's admission, at generation 5. */
	const TRIAL = { through: "trial", generation: 5 } as const;

	// Given: one event of each kind
	const events: BreakerEvent[] = [
		Success(TRIAL),
		Failure(TRIAL),
		Release(TRIAL),
		Probe(),
		Trial(),
	];

	// When: each is read with every accessor
	const read = events.map((event) => {
		return [success(event), failure(event), release(event)];
	});

	// Then: only the accessor named after an event's variant is Some
	assertEquals(
		read,
		[
			[Some(TRIAL), None(), None()],
			[None(), Some(TRIAL), None()],
			[None(), None(), Some(TRIAL)],
			[None(), None(), None()],
			[None(), None(), None()],
		],
		"each accessor should be Some only for its own variant",
	);
});

/**
 * The JobEvent constructors: one per variant, each building a `JobEvent`
 * of its own kind that holds what it was given.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { Succeeded } from "@/src/end/mini/core.ts";
import {
	Blocked,
	Cancelled,
	Finished,
	type FinishedEvent,
	JobEvent,
	Skipped,
	Started,
	StepFailed,
	StepStarted,
	StepSucceeded,
} from "./core.ts";

/** The job every event below is about. */
const JOB = "build";

/** The step the step events are about. */
const STEP = "compile";

Deno.test("each constructor builds its variant of JobEvent", () => {
	// Given: one event of each kind
	const events: JobEvent[] = [
		Started({ job: JOB }),
		StepStarted({ job: JOB, step: STEP }),
		StepSucceeded({ job: JOB, step: STEP }),
		StepFailed({ job: JOB, step: STEP, error: "exit 1" }),
		Finished({ job: JOB, outcome: Succeeded(0) }),
		Skipped({ job: JOB }),
		Blocked({ job: JOB, blockedBy: ["lint"] }),
		Cancelled({ job: JOB }),
	];

	// When: each is read as an enum
	const kinds = events.map((event) => unionKinds(event));

	// Then: each is a JobEvent of its own kind
	for (const event of events) {
		assertInstanceOf(
			event,
			JobEvent,
			"each constructor should build a JobEvent",
		);
	}

	assertInstanceOf(events[0], Enum, "an event should be an Enum");

	assertEquals(
		kinds,
		[
			"Started",
			"StepStarted",
			"StepSucceeded",
			"StepFailed",
			"Finished",
			"Skipped",
			"Blocked",
			"Cancelled",
		],
		"each constructor should build its own kind",
	);
});

Deno.test("a constructor's event holds the very payload it was given", () => {
	// Given: what a Finished event names
	const finished: FinishedEvent = { job: JOB, outcome: Succeeded(0) };

	// When: an event is built from it
	const event = Finished(finished);

	// Then: the event holds that payload, not a copy
	assertStrictEquals(
		union(event),
		finished,
		"a Finished event should hold the payload it was built with",
	);
});

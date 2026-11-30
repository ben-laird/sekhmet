/** The main JobEvent: a mini one with methods, whose payloads hold main values. */

import * as miniEnum from "@sekhmet/enum/core/mini";
import { Option } from "@sekhmet/enum/option";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { JobEnd } from "../../end/main/mod.ts";
import * as end from "../../end/mini/mod.ts";
import * as mini from "../mini/mod.ts";
import { Finished, JobEvent, StepFailed } from "./mod.ts";

/** The job every event below is about. */
const JOB = "build";

Deno.test("main JobEvent is a mini one, and fromMini views a mini one", () => {
	// Given: a mini event, its main view, and a main event
	const miniEvent = mini.Started({ job: JOB });
	const view = JobEvent.fromMini(miniEvent);
	const main = StepFailed({ job: JOB, step: "compile", error: "exit 1" });

	// When: each is checked against both classes

	// Then: both are main and mini, and a main event views as itself
	assertInstanceOf(
		view,
		JobEvent,
		"fromMini should view a mini event as a main one",
	);

	assertInstanceOf(main, mini.JobEvent, "a main event should be a mini one");

	assertEquals(
		miniEnum.unionKinds(view),
		"Started",
		"the main view should keep the mini event's variant",
	);

	assertStrictEquals(
		JobEvent.fromMini(main),
		main,
		"fromMini should return a main event unchanged",
	);
});

Deno.test("a main Finished event holds a main JobEnd, even built from a mini one", () => {
	// Given: a Finished event built from a mini outcome
	/** What the job returned. */
	const VALUE = 42;

	const event = Finished({ job: JOB, outcome: end.Succeeded(VALUE) });

	// When: its outcome is read
	const { outcome } = event.unwrapFinished();

	// Then: the outcome is main, with the value the job returned
	assertInstanceOf(outcome, JobEnd, "the outcome should be a main JobEnd");

	assertEquals(
		outcome.succeeded().unwrap(),
		VALUE,
		"the outcome should hold the job's value",
	);
});

Deno.test("main JobEvent methods read it, and return main values", () => {
	// Given: a main StepFailed event
	/** The step that failed. */
	const STEP = "compile";

	const event = StepFailed({ job: JOB, step: STEP, error: "exit 1" });

	// When: it is read with its methods
	const failed = event.stepFailed();

	// Then: they narrow and read it, and an accessor gives a main Option
	assert(
		event.isStepFailedAnd(({ step }) => step === STEP),
		"a StepFailed event should be StepFailed, with its step",
	);

	assert(
		!event.isStarted() && !event.isFinished(),
		"a StepFailed event should be neither Started nor Finished",
	);

	assertEquals(event.job(), JOB, "the event should name its job");

	assertInstanceOf(failed, Option, "an accessor should give a main Option");

	assertEquals(
		failed.map(({ step }) => step).unwrap(),
		STEP,
		"stepFailed should give what the event names",
	);

	assert(event.started().isNone(), "started should be None for StepFailed");
});

/**
 * The JobEvent accessors: each variant's accessor is `Some` of what it names
 * for that variant only.
 */
import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import { Succeeded } from "@/src/end/mini/core.ts";
import {
	blocked,
	cancelled,
	finished,
	job,
	skipped,
	started,
	stepFailed,
	stepStarted,
	stepSucceeded,
} from "./accessors.ts";
import {
	Blocked,
	type BlockedEvent,
	Cancelled,
	type CancelledEvent,
	Finished,
	type FinishedEvent,
	type JobEvent,
	Skipped,
	type SkippedEvent,
	Started,
	type StartedEvent,
	type StepEvent,
	StepFailed,
	type StepFailedEvent,
	StepStarted,
	StepSucceeded,
} from "./core.ts";

/** What the shared `Started` event names. */
const STARTED: StartedEvent = { job: "build" };

/** What the shared `StepStarted` event names. */
const STEP_STARTED: StepEvent = { job: "build", step: "compile" };

/** What the shared `StepSucceeded` event names. */
const STEP_SUCCEEDED: StepEvent = { job: "build", step: "compile" };

/** What the shared `StepFailed` event names. */
const STEP_FAILED: StepFailedEvent = {
	job: "build",
	step: "compile",
	error: "exit 1",
};

/** What the shared `Finished` event names. */
const FINISHED: FinishedEvent = { job: "build", outcome: Succeeded(0) };

/** What the shared `Skipped` event names. */
const SKIPPED: SkippedEvent = { job: "deploy" };

/** What the shared `Blocked` event names. */
const BLOCKED: BlockedEvent = { job: "deploy", blockedBy: ["build"] };

/** What the shared `Cancelled` event names. */
const CANCELLED: CancelledEvent = { job: "deploy" };

/** One event of each kind, in the order the variants are declared. */
const ALL: readonly JobEvent[] = [
	Started(STARTED),
	StepStarted(STEP_STARTED),
	StepSucceeded(STEP_SUCCEEDED),
	StepFailed(STEP_FAILED),
	Finished(FINISHED),
	Skipped(SKIPPED),
	Blocked(BLOCKED),
	Cancelled(CANCELLED),
];

Deno.test("every event names its job", () => {
	// Given: one event of each kind

	// When: each is read for its job
	const jobs = ALL.map((event) => job(event));

	// Then: each names the job it was built with
	assertEquals(
		jobs,
		[
			STARTED.job,
			STEP_STARTED.job,
			STEP_SUCCEEDED.job,
			STEP_FAILED.job,
			FINISHED.job,
			SKIPPED.job,
			BLOCKED.job,
			CANCELLED.job,
		],
		"job should read the job every variant names",
	);
});

Deno.test("started is Some for Started only", () => {
	// Given: one event of each kind

	// When: each is read with started
	const read = ALL.map((value) => started(value));

	// Then: only the Started one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 0) {
			assertEquals(
				unwrap(named),
				STARTED,
				"started should give what a Started event names",
			);
		} else {
			assert(isNone(named), "started should be None for another kind");
		}
	}
});

Deno.test("stepStarted is Some for StepStarted only", () => {
	// Given: one event of each kind

	// When: each is read with stepStarted
	const read = ALL.map((value) => stepStarted(value));

	// Then: only the StepStarted one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 1) {
			assertEquals(
				unwrap(named),
				STEP_STARTED,
				"stepStarted should give what a StepStarted event names",
			);
		} else {
			assert(isNone(named), "stepStarted should be None for another kind");
		}
	}
});

Deno.test("stepSucceeded is Some for StepSucceeded only", () => {
	// Given: one event of each kind

	// When: each is read with stepSucceeded
	const read = ALL.map((value) => stepSucceeded(value));

	// Then: only the StepSucceeded one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 2) {
			assertEquals(
				unwrap(named),
				STEP_SUCCEEDED,
				"stepSucceeded should give what a StepSucceeded event names",
			);
		} else {
			assert(isNone(named), "stepSucceeded should be None for another kind");
		}
	}
});

Deno.test("stepFailed is Some for StepFailed only", () => {
	// Given: one event of each kind

	// When: each is read with stepFailed
	const read = ALL.map((value) => stepFailed(value));

	// Then: only the StepFailed one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 3) {
			assertEquals(
				unwrap(named),
				STEP_FAILED,
				"stepFailed should give what a StepFailed event names",
			);
		} else {
			assert(isNone(named), "stepFailed should be None for another kind");
		}
	}
});

Deno.test("finished is Some for Finished only", () => {
	// Given: one event of each kind

	// When: each is read with finished
	const read = ALL.map((value) => finished(value));

	// Then: only the Finished one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 4) {
			assertEquals(
				unwrap(named),
				FINISHED,
				"finished should give what a Finished event names",
			);
		} else {
			assert(isNone(named), "finished should be None for another kind");
		}
	}
});

Deno.test("skipped is Some for Skipped only", () => {
	// Given: one event of each kind

	// When: each is read with skipped
	const read = ALL.map((value) => skipped(value));

	// Then: only the Skipped one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 5) {
			assertEquals(
				unwrap(named),
				SKIPPED,
				"skipped should give what a Skipped event names",
			);
		} else {
			assert(isNone(named), "skipped should be None for another kind");
		}
	}
});

Deno.test("blocked is Some for Blocked only", () => {
	// Given: one event of each kind

	// When: each is read with blocked
	const read = ALL.map((value) => blocked(value));

	// Then: only the Blocked one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 6) {
			assertEquals(
				unwrap(named),
				BLOCKED,
				"blocked should give what a Blocked event names",
			);
		} else {
			assert(isNone(named), "blocked should be None for another kind");
		}
	}
});

Deno.test("cancelled is Some for Cancelled only", () => {
	// Given: one event of each kind

	// When: each is read with cancelled
	const read = ALL.map((value) => cancelled(value));

	// Then: only the Cancelled one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 7) {
			assertEquals(
				unwrap(named),
				CANCELLED,
				"cancelled should give what a Cancelled event names",
			);
		} else {
			assert(isNone(named), "cancelled should be None for another kind");
		}
	}
});

/**
 * The JobEvent predicates: each `is…` holds for its own variant only, and narrows
 * it; each `is…And` also tests what the variant names.
 */
import { union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals } from "@std/assert";
import { Succeeded } from "@/src/end/mini/core.ts";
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
import {
	isBlocked,
	isBlockedAnd,
	isCancelled,
	isCancelledAnd,
	isFinished,
	isFinishedAnd,
	isSkipped,
	isSkippedAnd,
	isStarted,
	isStartedAnd,
	isStepFailed,
	isStepFailedAnd,
	isStepStarted,
	isStepStartedAnd,
	isStepSucceeded,
	isStepSucceededAnd,
} from "./predicates.ts";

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

Deno.test("each JobEvent predicate holds for its own kind only", () => {
	// Given: one event of each kind

	// When: each predicate tests every event
	const table = [
		isStarted,
		isStepStarted,
		isStepSucceeded,
		isStepFailed,
		isFinished,
		isSkipped,
		isBlocked,
		isCancelled,
	].map((is) => {
		return ALL.map((value) => is(value));
	});

	// Then: each holds on the diagonal alone
	assertEquals(
		table,
		[
			[true, false, false, false, false, false, false, false],
			[false, true, false, false, false, false, false, false],
			[false, false, true, false, false, false, false, false],
			[false, false, false, true, false, false, false, false],
			[false, false, false, false, true, false, false, false],
			[false, false, false, false, false, true, false, false],
			[false, false, false, false, false, false, true, false],
			[false, false, false, false, false, false, false, true],
		],
		"each predicate should hold for its own kind and no other",
	);
});

Deno.test("isStarted narrows to what a Started event names, and isStartedAnd tests it", () => {
	// Given: a Started event, typed as any event, and one of another kind
	const value: JobEvent = Started(STARTED);
	const other: JobEvent = StepStarted(STEP_STARTED);

	// When: it is narrowed
	assert(isStarted(value), "a Started event should be Started");

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		STARTED,
		"the narrowed event should read what it names",
	);

	assert(
		isStartedAnd(value, (named) => named === STARTED),
		"isStartedAnd should hold when the predicate does",
	);

	assert(
		!isStartedAnd(value, () => false),
		"isStartedAnd should fail when the predicate does",
	);

	assert(
		!isStartedAnd(other, () => true),
		"isStartedAnd should fail on another kind, whatever the predicate",
	);
});

Deno.test("isStepStarted narrows to what a StepStarted event names, and isStepStartedAnd tests it", () => {
	// Given: a StepStarted event, typed as any event, and one of another kind
	const value: JobEvent = StepStarted(STEP_STARTED);
	const other: JobEvent = StepSucceeded(STEP_SUCCEEDED);

	// When: it is narrowed
	assert(isStepStarted(value), "a StepStarted event should be StepStarted");

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		STEP_STARTED,
		"the narrowed event should read what it names",
	);

	assert(
		isStepStartedAnd(value, (named) => named === STEP_STARTED),
		"isStepStartedAnd should hold when the predicate does",
	);

	assert(
		!isStepStartedAnd(value, () => false),
		"isStepStartedAnd should fail when the predicate does",
	);

	assert(
		!isStepStartedAnd(other, () => true),
		"isStepStartedAnd should fail on another kind, whatever the predicate",
	);
});

Deno.test("isStepSucceeded narrows to what a StepSucceeded event names, and isStepSucceededAnd tests it", () => {
	// Given: a StepSucceeded event, typed as any event, and one of another kind
	const value: JobEvent = StepSucceeded(STEP_SUCCEEDED);
	const other: JobEvent = StepFailed(STEP_FAILED);

	// When: it is narrowed
	assert(
		isStepSucceeded(value),
		"a StepSucceeded event should be StepSucceeded",
	);

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		STEP_SUCCEEDED,
		"the narrowed event should read what it names",
	);

	assert(
		isStepSucceededAnd(value, (named) => named === STEP_SUCCEEDED),
		"isStepSucceededAnd should hold when the predicate does",
	);

	assert(
		!isStepSucceededAnd(value, () => false),
		"isStepSucceededAnd should fail when the predicate does",
	);

	assert(
		!isStepSucceededAnd(other, () => true),
		"isStepSucceededAnd should fail on another kind, whatever the predicate",
	);
});

Deno.test("isStepFailed narrows to what a StepFailed event names, and isStepFailedAnd tests it", () => {
	// Given: a StepFailed event, typed as any event, and one of another kind
	const value: JobEvent = StepFailed(STEP_FAILED);
	const other: JobEvent = Finished(FINISHED);

	// When: it is narrowed
	assert(isStepFailed(value), "a StepFailed event should be StepFailed");

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		STEP_FAILED,
		"the narrowed event should read what it names",
	);

	assert(
		isStepFailedAnd(value, (named) => named === STEP_FAILED),
		"isStepFailedAnd should hold when the predicate does",
	);

	assert(
		!isStepFailedAnd(value, () => false),
		"isStepFailedAnd should fail when the predicate does",
	);

	assert(
		!isStepFailedAnd(other, () => true),
		"isStepFailedAnd should fail on another kind, whatever the predicate",
	);
});

Deno.test("isFinished narrows to what a Finished event names, and isFinishedAnd tests it", () => {
	// Given: a Finished event, typed as any event, and one of another kind
	const value: JobEvent = Finished(FINISHED);
	const other: JobEvent = Skipped(SKIPPED);

	// When: it is narrowed
	assert(isFinished(value), "a Finished event should be Finished");

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		FINISHED,
		"the narrowed event should read what it names",
	);

	assert(
		isFinishedAnd(value, (named) => named === FINISHED),
		"isFinishedAnd should hold when the predicate does",
	);

	assert(
		!isFinishedAnd(value, () => false),
		"isFinishedAnd should fail when the predicate does",
	);

	assert(
		!isFinishedAnd(other, () => true),
		"isFinishedAnd should fail on another kind, whatever the predicate",
	);
});

Deno.test("isSkipped narrows to what a Skipped event names, and isSkippedAnd tests it", () => {
	// Given: a Skipped event, typed as any event, and one of another kind
	const value: JobEvent = Skipped(SKIPPED);
	const other: JobEvent = Blocked(BLOCKED);

	// When: it is narrowed
	assert(isSkipped(value), "a Skipped event should be Skipped");

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		SKIPPED,
		"the narrowed event should read what it names",
	);

	assert(
		isSkippedAnd(value, (named) => named === SKIPPED),
		"isSkippedAnd should hold when the predicate does",
	);

	assert(
		!isSkippedAnd(value, () => false),
		"isSkippedAnd should fail when the predicate does",
	);

	assert(
		!isSkippedAnd(other, () => true),
		"isSkippedAnd should fail on another kind, whatever the predicate",
	);
});

Deno.test("isBlocked narrows to what a Blocked event names, and isBlockedAnd tests it", () => {
	// Given: a Blocked event, typed as any event, and one of another kind
	const value: JobEvent = Blocked(BLOCKED);
	const other: JobEvent = Cancelled(CANCELLED);

	// When: it is narrowed
	assert(isBlocked(value), "a Blocked event should be Blocked");

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		BLOCKED,
		"the narrowed event should read what it names",
	);

	assert(
		isBlockedAnd(value, (named) => named === BLOCKED),
		"isBlockedAnd should hold when the predicate does",
	);

	assert(
		!isBlockedAnd(value, () => false),
		"isBlockedAnd should fail when the predicate does",
	);

	assert(
		!isBlockedAnd(other, () => true),
		"isBlockedAnd should fail on another kind, whatever the predicate",
	);
});

Deno.test("isCancelled narrows to what a Cancelled event names, and isCancelledAnd tests it", () => {
	// Given: a Cancelled event, typed as any event, and one of another kind
	const value: JobEvent = Cancelled(CANCELLED);
	const other: JobEvent = Started(STARTED);

	// When: it is narrowed
	assert(isCancelled(value), "a Cancelled event should be Cancelled");

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		CANCELLED,
		"the narrowed event should read what it names",
	);

	assert(
		isCancelledAnd(value, (named) => named === CANCELLED),
		"isCancelledAnd should hold when the predicate does",
	);

	assert(
		!isCancelledAnd(value, () => false),
		"isCancelledAnd should fail when the predicate does",
	);

	assert(
		!isCancelledAnd(other, () => true),
		"isCancelledAnd should fail on another kind, whatever the predicate",
	);
});

/**
 * Testing a job event: an `isK` for each variant `K`, with an `…And` form that also
 * tests what it names.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type {
	BlockedEvent,
	CancelledEvent,
	FinishedEvent,
	JobEvent,
	JobEventVariants,
	SkippedEvent,
	StartedEvent,
	StepEvent,
	StepFailedEvent,
} from "./core.ts";

/**
 * Checks whether an event is `Started`: a job's body is about to run.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `Started`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isStarted, Started, StepStarted } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStarted(Started({ job: "build" })), true);
 * assertEquals(isStarted(StepStarted({ job: "build", step: "compile" })), false);
 * ```
 */
export function isStarted(
	self: JobEvent,
): self is Enum<Isolate<JobEventVariants, "Started">> & JobEvent {
	return isolate(self, "Started");
}

/**
 * Checks whether an event is `Started`, and what it names
 * satisfies a predicate.
 *
 * On an event already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `Started` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isStartedAnd, Started } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStartedAnd(Started({ job: "build" }), () => true), true);
 * assertEquals(isStartedAnd(Started({ job: "build" }), () => false), false);
 * ```
 */
export function isStartedAnd(
	self: Enum<Isolate<JobEventVariants, "Started">> & JobEvent,
	predicate: (started: StartedEvent) => boolean,
): boolean;
/**
 * Checks whether an event is `Started`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * an event not yet narrowed to `Started`.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `Started` and the predicate holds
 */
export function isStartedAnd(
	self: JobEvent,
	predicate: (started: StartedEvent) => boolean,
): self is Enum<Isolate<JobEventVariants, "Started">> & JobEvent;
export function isStartedAnd(
	self: JobEvent,
	predicate: (started: StartedEvent) => boolean,
): boolean {
	return isolateAnd(self, "Started", predicate);
}

/**
 * Checks whether an event is `StepStarted`: a `r.step` of a job began.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `StepStarted`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isStepStarted, StepStarted, StepSucceeded } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStepStarted(StepStarted({ job: "build", step: "compile" })), true);
 * assertEquals(isStepStarted(StepSucceeded({ job: "build", step: "compile" })), false);
 * ```
 */
export function isStepStarted(
	self: JobEvent,
): self is Enum<Isolate<JobEventVariants, "StepStarted">> & JobEvent {
	return isolate(self, "StepStarted");
}

/**
 * Checks whether an event is `StepStarted`, and what it names
 * satisfies a predicate.
 *
 * On an event already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `StepStarted` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isStepStartedAnd, StepStarted } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStepStartedAnd(StepStarted({ job: "build", step: "compile" }), () => true), true);
 * assertEquals(isStepStartedAnd(StepStarted({ job: "build", step: "compile" }), () => false), false);
 * ```
 */
export function isStepStartedAnd(
	self: Enum<Isolate<JobEventVariants, "StepStarted">> & JobEvent,
	predicate: (stepStarted: StepEvent) => boolean,
): boolean;
/**
 * Checks whether an event is `StepStarted`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * an event not yet narrowed to `StepStarted`.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `StepStarted` and the predicate holds
 */
export function isStepStartedAnd(
	self: JobEvent,
	predicate: (stepStarted: StepEvent) => boolean,
): self is Enum<Isolate<JobEventVariants, "StepStarted">> & JobEvent;
export function isStepStartedAnd(
	self: JobEvent,
	predicate: (stepStarted: StepEvent) => boolean,
): boolean {
	return isolateAnd(self, "StepStarted", predicate);
}

/**
 * Checks whether an event is `StepSucceeded`: a `r.step` of a job succeeded.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `StepSucceeded`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isStepSucceeded, StepFailed, StepSucceeded } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStepSucceeded(StepSucceeded({ job: "build", step: "compile" })), true);
 * assertEquals(isStepSucceeded(StepFailed({ job: "build", step: "compile", error: "exit 1" })), false);
 * ```
 */
export function isStepSucceeded(
	self: JobEvent,
): self is Enum<Isolate<JobEventVariants, "StepSucceeded">> & JobEvent {
	return isolate(self, "StepSucceeded");
}

/**
 * Checks whether an event is `StepSucceeded`, and what it names
 * satisfies a predicate.
 *
 * On an event already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `StepSucceeded` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isStepSucceededAnd, StepSucceeded } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStepSucceededAnd(StepSucceeded({ job: "build", step: "compile" }), () => true), true);
 * assertEquals(isStepSucceededAnd(StepSucceeded({ job: "build", step: "compile" }), () => false), false);
 * ```
 */
export function isStepSucceededAnd(
	self: Enum<Isolate<JobEventVariants, "StepSucceeded">> & JobEvent,
	predicate: (stepSucceeded: StepEvent) => boolean,
): boolean;
/**
 * Checks whether an event is `StepSucceeded`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * an event not yet narrowed to `StepSucceeded`.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `StepSucceeded` and the predicate holds
 */
export function isStepSucceededAnd(
	self: JobEvent,
	predicate: (stepSucceeded: StepEvent) => boolean,
): self is Enum<Isolate<JobEventVariants, "StepSucceeded">> & JobEvent;
export function isStepSucceededAnd(
	self: JobEvent,
	predicate: (stepSucceeded: StepEvent) => boolean,
): boolean {
	return isolateAnd(self, "StepSucceeded", predicate);
}

/**
 * Checks whether an event is `StepFailed`: a `r.step` of a job failed.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `StepFailed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, isStepFailed, StepFailed } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStepFailed(StepFailed({ job: "build", step: "compile", error: "exit 1" })), true);
 * assertEquals(isStepFailed(Finished({ job: "build", outcome: Succeeded(0) })), false);
 * ```
 */
export function isStepFailed(
	self: JobEvent,
): self is Enum<Isolate<JobEventVariants, "StepFailed">> & JobEvent {
	return isolate(self, "StepFailed");
}

/**
 * Checks whether an event is `StepFailed`, and what it names
 * satisfies a predicate.
 *
 * On an event already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `StepFailed` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isStepFailedAnd, StepFailed } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStepFailedAnd(StepFailed({ job: "build", step: "compile", error: "exit 1" }), () => true), true);
 * assertEquals(isStepFailedAnd(StepFailed({ job: "build", step: "compile", error: "exit 1" }), () => false), false);
 * ```
 */
export function isStepFailedAnd(
	self: Enum<Isolate<JobEventVariants, "StepFailed">> & JobEvent,
	predicate: (stepFailed: StepFailedEvent) => boolean,
): boolean;
/**
 * Checks whether an event is `StepFailed`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * an event not yet narrowed to `StepFailed`.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `StepFailed` and the predicate holds
 */
export function isStepFailedAnd(
	self: JobEvent,
	predicate: (stepFailed: StepFailedEvent) => boolean,
): self is Enum<Isolate<JobEventVariants, "StepFailed">> & JobEvent;
export function isStepFailedAnd(
	self: JobEvent,
	predicate: (stepFailed: StepFailedEvent) => boolean,
): boolean {
	return isolateAnd(self, "StepFailed", predicate);
}

/**
 * Checks whether an event is `Finished`: a job's body returned or threw.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `Finished`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, isFinished, Skipped } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isFinished(Finished({ job: "build", outcome: Succeeded(0) })), true);
 * assertEquals(isFinished(Skipped({ job: "deploy" })), false);
 * ```
 */
export function isFinished(
	self: JobEvent,
): self is Enum<Isolate<JobEventVariants, "Finished">> & JobEvent {
	return isolate(self, "Finished");
}

/**
 * Checks whether an event is `Finished`, and what it names
 * satisfies a predicate.
 *
 * On an event already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `Finished` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, isFinishedAnd } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isFinishedAnd(Finished({ job: "build", outcome: Succeeded(0) }), () => true), true);
 * assertEquals(isFinishedAnd(Finished({ job: "build", outcome: Succeeded(0) }), () => false), false);
 * ```
 */
export function isFinishedAnd(
	self: Enum<Isolate<JobEventVariants, "Finished">> & JobEvent,
	predicate: (finished: FinishedEvent) => boolean,
): boolean;
/**
 * Checks whether an event is `Finished`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * an event not yet narrowed to `Finished`.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `Finished` and the predicate holds
 */
export function isFinishedAnd(
	self: JobEvent,
	predicate: (finished: FinishedEvent) => boolean,
): self is Enum<Isolate<JobEventVariants, "Finished">> & JobEvent;
export function isFinishedAnd(
	self: JobEvent,
	predicate: (finished: FinishedEvent) => boolean,
): boolean {
	return isolateAnd(self, "Finished", predicate);
}

/**
 * Checks whether an event is `Skipped`: a job was skipped before its body.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `Skipped`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, isSkipped, Skipped } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isSkipped(Skipped({ job: "deploy" })), true);
 * assertEquals(isSkipped(Blocked({ job: "deploy", blockedBy: ["build"] })), false);
 * ```
 */
export function isSkipped(
	self: JobEvent,
): self is Enum<Isolate<JobEventVariants, "Skipped">> & JobEvent {
	return isolate(self, "Skipped");
}

/**
 * Checks whether an event is `Skipped`, and what it names
 * satisfies a predicate.
 *
 * On an event already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `Skipped` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSkippedAnd, Skipped } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isSkippedAnd(Skipped({ job: "deploy" }), () => true), true);
 * assertEquals(isSkippedAnd(Skipped({ job: "deploy" }), () => false), false);
 * ```
 */
export function isSkippedAnd(
	self: Enum<Isolate<JobEventVariants, "Skipped">> & JobEvent,
	predicate: (skipped: SkippedEvent) => boolean,
): boolean;
/**
 * Checks whether an event is `Skipped`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * an event not yet narrowed to `Skipped`.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `Skipped` and the predicate holds
 */
export function isSkippedAnd(
	self: JobEvent,
	predicate: (skipped: SkippedEvent) => boolean,
): self is Enum<Isolate<JobEventVariants, "Skipped">> & JobEvent;
export function isSkippedAnd(
	self: JobEvent,
	predicate: (skipped: SkippedEvent) => boolean,
): boolean {
	return isolateAnd(self, "Skipped", predicate);
}

/**
 * Checks whether an event is `Blocked`: a job was blocked before its body.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `Blocked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Cancelled, isBlocked } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isBlocked(Blocked({ job: "deploy", blockedBy: ["build"] })), true);
 * assertEquals(isBlocked(Cancelled({ job: "deploy" })), false);
 * ```
 */
export function isBlocked(
	self: JobEvent,
): self is Enum<Isolate<JobEventVariants, "Blocked">> & JobEvent {
	return isolate(self, "Blocked");
}

/**
 * Checks whether an event is `Blocked`, and what it names
 * satisfies a predicate.
 *
 * On an event already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `Blocked` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, isBlockedAnd } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isBlockedAnd(Blocked({ job: "deploy", blockedBy: ["build"] }), () => true), true);
 * assertEquals(isBlockedAnd(Blocked({ job: "deploy", blockedBy: ["build"] }), () => false), false);
 * ```
 */
export function isBlockedAnd(
	self: Enum<Isolate<JobEventVariants, "Blocked">> & JobEvent,
	predicate: (blocked: BlockedEvent) => boolean,
): boolean;
/**
 * Checks whether an event is `Blocked`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * an event not yet narrowed to `Blocked`.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `Blocked` and the predicate holds
 */
export function isBlockedAnd(
	self: JobEvent,
	predicate: (blocked: BlockedEvent) => boolean,
): self is Enum<Isolate<JobEventVariants, "Blocked">> & JobEvent;
export function isBlockedAnd(
	self: JobEvent,
	predicate: (blocked: BlockedEvent) => boolean,
): boolean {
	return isolateAnd(self, "Blocked", predicate);
}

/**
 * Checks whether an event is `Cancelled`: a job was cancelled before or while its body ran.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `Cancelled`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cancelled, isCancelled, Started } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isCancelled(Cancelled({ job: "deploy" })), true);
 * assertEquals(isCancelled(Started({ job: "build" })), false);
 * ```
 */
export function isCancelled(
	self: JobEvent,
): self is Enum<Isolate<JobEventVariants, "Cancelled">> & JobEvent {
	return isolate(self, "Cancelled");
}

/**
 * Checks whether an event is `Cancelled`, and what it names
 * satisfies a predicate.
 *
 * On an event already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `Cancelled` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cancelled, isCancelledAnd } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isCancelledAnd(Cancelled({ job: "deploy" }), () => true), true);
 * assertEquals(isCancelledAnd(Cancelled({ job: "deploy" }), () => false), false);
 * ```
 */
export function isCancelledAnd(
	self: Enum<Isolate<JobEventVariants, "Cancelled">> & JobEvent,
	predicate: (cancelled: CancelledEvent) => boolean,
): boolean;
/**
 * Checks whether an event is `Cancelled`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * an event not yet narrowed to `Cancelled`.
 *
 * @param self The event to check
 * @param predicate Tests what it names
 * @returns Whether it is `Cancelled` and the predicate holds
 */
export function isCancelledAnd(
	self: JobEvent,
	predicate: (cancelled: CancelledEvent) => boolean,
): self is Enum<Isolate<JobEventVariants, "Cancelled">> & JobEvent;
export function isCancelledAnd(
	self: JobEvent,
	predicate: (cancelled: CancelledEvent) => boolean,
): boolean {
	return isolateAnd(self, "Cancelled", predicate);
}

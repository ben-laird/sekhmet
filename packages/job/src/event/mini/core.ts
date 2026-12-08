/**
 * The {@linkcode JobEvent} class, what each of its variants names, and its
 * `Started`, `StepStarted`, `StepSucceeded`, `StepFailed`, `Finished`,
 * `Skipped`, `Blocked` and `Cancelled` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { JobEnd } from "@/src/end/mini/core.ts";

/** A job whose body is about to run. */
export interface StartedEvent {
	/** The job's name */
	readonly job: string;
}

/** A step of a job that began, or succeeded. */
export interface StepEvent {
	/** The job's name */
	readonly job: string;
	/** The step's name */
	readonly step: string;
}

/** A step of a job that failed, and what it threw. */
export interface StepFailedEvent {
	/** The job's name */
	readonly job: string;
	/** The step's name */
	readonly step: string;
	/** What the step threw or rejected with */
	readonly error: unknown;
}

/** A job whose body returned or threw, and how it ended. */
export interface FinishedEvent {
	/** The job's name */
	readonly job: string;
	/** How the job ended: `Succeeded` or `Failed` */
	readonly outcome: JobEnd<unknown>;
}

/** A job skipped before its body. */
export interface SkippedEvent {
	/** The job's name */
	readonly job: string;
}

/** A job blocked before its body, and the needs that blocked it. */
export interface BlockedEvent {
	/** The job's name */
	readonly job: string;
	/** The needs that failed or were blocked, in plan order */
	readonly blockedBy: readonly string[];
}

/** A job cancelled before or while its body ran. */
export interface CancelledEvent {
	/** The job's name */
	readonly job: string;
}

/**
 * The variants of a {@linkcode JobEvent}, for type-level work on them.
 */
type Variants = Split<{
	/** The body is about to run. */
	Started: [started: StartedEvent];
	/** A `r.step` began. */
	StepStarted: [stepStarted: StepEvent];
	/** A `r.step` succeeded. */
	StepSucceeded: [stepSucceeded: StepEvent];
	/** A `r.step` failed, with what it threw. */
	StepFailed: [stepFailed: StepFailedEvent];
	/** The body returned (`Succeeded`) or threw (`Failed`). */
	Finished: [finished: FinishedEvent];
	/** The job was skipped before its body. */
	Skipped: [skipped: SkippedEvent];
	/** The job was blocked before its body. */
	Blocked: [blocked: BlockedEvent];
	/** The job was cancelled before or while its body ran. */
	Cancelled: [cancelled: CancelledEvent];
}>;

export type { Variants as JobEventVariants };

/**
 * One thing that happened in a run, passed to `runJobs`'s `onEvent`.
 *
 * Every job ends with exactly one of `Finished`, `Skipped`, `Blocked` or
 * `Cancelled`, after the terminal event of every job it needs. Events start
 * only once the whole graph is planned: a plan that throws is a panic
 * rethrown before any job starts, so it has no event. An `onEvent` that
 * throws gets no more events.
 *
 * - `Started`: the body is about to run.
 * - `StepStarted`, then `StepSucceeded` or `StepFailed` (with what it threw):
 *   a `r.step` began and ended, between the job's `Started` and its terminal
 *   event.
 * - `Finished`: the body returned (`Succeeded`) or threw (`Failed`).
 * - `Skipped`, `Blocked`: decided before the body, so no `Started`.
 * - `Cancelled`: stopped before the body started, or while it ran (the body
 *   threw the abort itself).
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Blocked, type JobEvent } from "@sekhmet/job/event/mini";
 *
 * const event: JobEvent = Blocked({ job: "deploy", blockedBy: ["build"] });
 * const line = match(event)({
 * 	Started: ({ job }) => `${job} started`,
 * 	StepStarted: ({ job, step }) => `${job}/${step} started`,
 * 	StepSucceeded: ({ job, step }) => `${job}/${step} succeeded`,
 * 	StepFailed: ({ job, step }) => `${job}/${step} failed`,
 * 	Finished: ({ job }) => `${job} finished`,
 * 	Skipped: ({ job }) => `${job} skipped`,
 * 	Blocked: ({ job, blockedBy }) => `${job} blocked by ${blockedBy.join(", ")}`,
 * 	Cancelled: ({ job }) => `${job} cancelled`,
 * });
 *
 * assertEquals(line, "deploy blocked by build");
 * ```
 */
export class JobEvent extends Enum<Variants> {}

/**
 * A job's body is about to run.
 *
 * @param started The job
 * @returns The `Started` event
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isStarted, Started } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStarted(Started({ job: "build" })), true);
 * ```
 */
export function Started(started: StartedEvent): JobEvent {
	return new JobEvent("Started", started);
}

/**
 * A `r.step` of a job began.
 *
 * @param stepStarted The job and the step
 * @returns The `StepStarted` event
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isStepStarted, StepStarted } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStepStarted(StepStarted({ job: "build", step: "compile" })), true);
 * ```
 */
export function StepStarted(stepStarted: StepEvent): JobEvent {
	return new JobEvent("StepStarted", stepStarted);
}

/**
 * A `r.step` of a job succeeded.
 *
 * @param stepSucceeded The job and the step
 * @returns The `StepSucceeded` event
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isStepSucceeded, StepSucceeded } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStepSucceeded(StepSucceeded({ job: "build", step: "compile" })), true);
 * ```
 */
export function StepSucceeded(stepSucceeded: StepEvent): JobEvent {
	return new JobEvent("StepSucceeded", stepSucceeded);
}

/**
 * A `r.step` of a job failed, with what it threw.
 *
 * @param stepFailed The job, the step, and what it threw
 * @returns The `StepFailed` event
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isStepFailed, StepFailed } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isStepFailed(StepFailed({ job: "build", step: "compile", error: "exit 1" })), true);
 * ```
 */
export function StepFailed(stepFailed: StepFailedEvent): JobEvent {
	return new JobEvent("StepFailed", stepFailed);
}

/**
 * A job's body returned or threw, ending as `outcome`.
 *
 * @param finished The job, and how it ended
 * @returns The `Finished` event
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, isFinished } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isFinished(Finished({ job: "build", outcome: Succeeded(0) })), true);
 * ```
 */
export function Finished(finished: FinishedEvent): JobEvent {
	return new JobEvent("Finished", finished);
}

/**
 * A job was skipped before its body.
 *
 * @param skipped The job
 * @returns The `Skipped` event
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSkipped, Skipped } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isSkipped(Skipped({ job: "deploy" })), true);
 * ```
 */
export function Skipped(skipped: SkippedEvent): JobEvent {
	return new JobEvent("Skipped", skipped);
}

/**
 * A job was blocked before its body by the needs in `blockedBy`.
 *
 * @param blocked The job, and the needs that blocked it
 * @returns The `Blocked` event
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, isBlocked } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isBlocked(Blocked({ job: "deploy", blockedBy: ["build"] })), true);
 * ```
 */
export function Blocked(blocked: BlockedEvent): JobEvent {
	return new JobEvent("Blocked", blocked);
}

/**
 * A job was cancelled before or while its body ran.
 *
 * @param cancelled The job
 * @returns The `Cancelled` event
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cancelled, isCancelled } from "@sekhmet/job/event/mini";
 *
 * assertEquals(isCancelled(Cancelled({ job: "deploy" })), true);
 * ```
 */
export function Cancelled(cancelled: CancelledEvent): JobEvent {
	return new JobEvent("Cancelled", cancelled);
}

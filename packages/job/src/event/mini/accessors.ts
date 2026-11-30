/**
 * Reading a job event: `job`, which every variant names; and `started`,
 * `stepStarted`, `stepSucceeded`, `stepFailed`, `finished`, `skipped`,
 * `blocked` and `cancelled`, each variant's whole payload as an `Option`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type {
	BlockedEvent,
	CancelledEvent,
	FinishedEvent,
	JobEvent,
	SkippedEvent,
	StartedEvent,
	StepEvent,
	StepFailedEvent,
} from "./core.ts";

/**
 * The name of the job this event is about, which every variant names.
 *
 * @param self The event to read
 * @returns The job's name
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { job, StepStarted } from "@sekhmet/job/event/mini";
 *
 * assertEquals(job(StepStarted({ job: "build", step: "compile" })), "build");
 * ```
 */
export function job(self: JobEvent): string {
	return match(self)({
		Started: ({ job }) => job,
		StepStarted: ({ job }) => job,
		StepSucceeded: ({ job }) => job,
		StepFailed: ({ job }) => job,
		Finished: ({ job }) => job,
		Skipped: ({ job }) => job,
		Blocked: ({ job }) => job,
		Cancelled: ({ job }) => job,
	});
}

/**
 * What the event names, if it is `Started` (a job's body is about to run).
 *
 * @param self The event to read
 * @returns `Some(started)` for `Started`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Started, started, StepStarted } from "@sekhmet/job/event/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(started(Started({ job: "build" }))), { job: "build" });
 * assertEquals(isNone(started(StepStarted({ job: "build", step: "compile" }))), true);
 * ```
 */
export function started(self: JobEvent): Option<StartedEvent> {
	return match(self)({
		Started: (value) => Some(value),
		StepStarted: () => None<StartedEvent>(),
		StepSucceeded: () => None<StartedEvent>(),
		StepFailed: () => None<StartedEvent>(),
		Finished: () => None<StartedEvent>(),
		Skipped: () => None<StartedEvent>(),
		Blocked: () => None<StartedEvent>(),
		Cancelled: () => None<StartedEvent>(),
	});
}

/**
 * What the event names, if it is `StepStarted` (a `r.step` of a job began).
 *
 * @param self The event to read
 * @returns `Some(stepStarted)` for `StepStarted`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { StepStarted, stepStarted, StepSucceeded } from "@sekhmet/job/event/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(stepStarted(StepStarted({ job: "build", step: "compile" }))), { job: "build", step: "compile" });
 * assertEquals(isNone(stepStarted(StepSucceeded({ job: "build", step: "compile" }))), true);
 * ```
 */
export function stepStarted(self: JobEvent): Option<StepEvent> {
	return match(self)({
		Started: () => None<StepEvent>(),
		StepStarted: (value) => Some(value),
		StepSucceeded: () => None<StepEvent>(),
		StepFailed: () => None<StepEvent>(),
		Finished: () => None<StepEvent>(),
		Skipped: () => None<StepEvent>(),
		Blocked: () => None<StepEvent>(),
		Cancelled: () => None<StepEvent>(),
	});
}

/**
 * What the event names, if it is `StepSucceeded` (a `r.step` of a job succeeded).
 *
 * @param self The event to read
 * @returns `Some(stepSucceeded)` for `StepSucceeded`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { StepFailed, StepSucceeded, stepSucceeded } from "@sekhmet/job/event/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(stepSucceeded(StepSucceeded({ job: "build", step: "compile" }))), { job: "build", step: "compile" });
 * assertEquals(isNone(stepSucceeded(StepFailed({ job: "build", step: "compile", error: "exit 1" }))), true);
 * ```
 */
export function stepSucceeded(self: JobEvent): Option<StepEvent> {
	return match(self)({
		Started: () => None<StepEvent>(),
		StepStarted: () => None<StepEvent>(),
		StepSucceeded: (value) => Some(value),
		StepFailed: () => None<StepEvent>(),
		Finished: () => None<StepEvent>(),
		Skipped: () => None<StepEvent>(),
		Blocked: () => None<StepEvent>(),
		Cancelled: () => None<StepEvent>(),
	});
}

/**
 * What the event names, if it is `StepFailed` (a `r.step` of a job failed).
 *
 * @param self The event to read
 * @returns `Some(stepFailed)` for `StepFailed`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, StepFailed, stepFailed } from "@sekhmet/job/event/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(stepFailed(StepFailed({ job: "build", step: "compile", error: "exit 1" }))), { job: "build", step: "compile", error: "exit 1" });
 * assertEquals(isNone(stepFailed(Finished({ job: "build", outcome: Succeeded(0) }))), true);
 * ```
 */
export function stepFailed(self: JobEvent): Option<StepFailedEvent> {
	return match(self)({
		Started: () => None<StepFailedEvent>(),
		StepStarted: () => None<StepFailedEvent>(),
		StepSucceeded: () => None<StepFailedEvent>(),
		StepFailed: (value) => Some(value),
		Finished: () => None<StepFailedEvent>(),
		Skipped: () => None<StepFailedEvent>(),
		Blocked: () => None<StepFailedEvent>(),
		Cancelled: () => None<StepFailedEvent>(),
	});
}

/**
 * What the event names, if it is `Finished` (a job's body returned or threw).
 *
 * @param self The event to read
 * @returns `Some(finished)` for `Finished`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, finished, Skipped } from "@sekhmet/job/event/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(finished(Finished({ job: "build", outcome: Succeeded(0) }))).job, "build");
 * assertEquals(isNone(finished(Skipped({ job: "deploy" }))), true);
 * ```
 */
export function finished(self: JobEvent): Option<FinishedEvent> {
	return match(self)({
		Started: () => None<FinishedEvent>(),
		StepStarted: () => None<FinishedEvent>(),
		StepSucceeded: () => None<FinishedEvent>(),
		StepFailed: () => None<FinishedEvent>(),
		Finished: (value) => Some(value),
		Skipped: () => None<FinishedEvent>(),
		Blocked: () => None<FinishedEvent>(),
		Cancelled: () => None<FinishedEvent>(),
	});
}

/**
 * What the event names, if it is `Skipped` (a job was skipped before its body).
 *
 * @param self The event to read
 * @returns `Some(skipped)` for `Skipped`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Skipped, skipped } from "@sekhmet/job/event/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(skipped(Skipped({ job: "deploy" }))), { job: "deploy" });
 * assertEquals(isNone(skipped(Blocked({ job: "deploy", blockedBy: ["build"] }))), true);
 * ```
 */
export function skipped(self: JobEvent): Option<SkippedEvent> {
	return match(self)({
		Started: () => None<SkippedEvent>(),
		StepStarted: () => None<SkippedEvent>(),
		StepSucceeded: () => None<SkippedEvent>(),
		StepFailed: () => None<SkippedEvent>(),
		Finished: () => None<SkippedEvent>(),
		Skipped: (value) => Some(value),
		Blocked: () => None<SkippedEvent>(),
		Cancelled: () => None<SkippedEvent>(),
	});
}

/**
 * What the event names, if it is `Blocked` (a job was blocked before its body).
 *
 * @param self The event to read
 * @returns `Some(blocked)` for `Blocked`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, blocked, Cancelled } from "@sekhmet/job/event/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(blocked(Blocked({ job: "deploy", blockedBy: ["build"] }))), { job: "deploy", blockedBy: ["build"] });
 * assertEquals(isNone(blocked(Cancelled({ job: "deploy" }))), true);
 * ```
 */
export function blocked(self: JobEvent): Option<BlockedEvent> {
	return match(self)({
		Started: () => None<BlockedEvent>(),
		StepStarted: () => None<BlockedEvent>(),
		StepSucceeded: () => None<BlockedEvent>(),
		StepFailed: () => None<BlockedEvent>(),
		Finished: () => None<BlockedEvent>(),
		Skipped: () => None<BlockedEvent>(),
		Blocked: (value) => Some(value),
		Cancelled: () => None<BlockedEvent>(),
	});
}

/**
 * What the event names, if it is `Cancelled` (a job was cancelled before or while its body ran).
 *
 * @param self The event to read
 * @returns `Some(cancelled)` for `Cancelled`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cancelled, cancelled, Started } from "@sekhmet/job/event/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(cancelled(Cancelled({ job: "deploy" }))), { job: "deploy" });
 * assertEquals(isNone(cancelled(Started({ job: "build" }))), true);
 * ```
 */
export function cancelled(self: JobEvent): Option<CancelledEvent> {
	return match(self)({
		Started: () => None<CancelledEvent>(),
		StepStarted: () => None<CancelledEvent>(),
		StepSucceeded: () => None<CancelledEvent>(),
		StepFailed: () => None<CancelledEvent>(),
		Finished: () => None<CancelledEvent>(),
		Skipped: () => None<CancelledEvent>(),
		Blocked: () => None<CancelledEvent>(),
		Cancelled: (value) => Some(value),
	});
}

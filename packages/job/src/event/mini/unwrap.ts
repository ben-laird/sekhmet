/**
 * Getting what an event names out of it: for each variant,
 * `expect…` and `unwrap…` return what it names and panic otherwise, and
 * `unwrap…Or` and `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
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
 * Returns what the event names if it is `Started`, or panics with
 * `message` otherwise.
 *
 * @param self The event to unwrap
 * @param message The panic's message if it is not `Started`
 * @returns What it names
 * @throws {Panic} With `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectStarted, Started, StepStarted } from "@sekhmet/job/event/mini";
 *
 * assertEquals(expectStarted(Started({ job: "build" }), "must be Started"), { job: "build" });
 * assertThrows(() => expectStarted(StepStarted({ job: "build", step: "compile" }), "must be Started"), Panic, "must be Started");
 * ```
 */
export function expectStarted(self: JobEvent, message: string): StartedEvent {
	assertIsolated(self, "Started", message);

	return union(self);
}

/**
 * Returns what the event names if it is `Started`, or panics otherwise.
 * Prefer {@linkcode expectStarted}, whose message says why it should be
 * `Started`.
 *
 * @param self The event to unwrap
 * @returns What it names
 * @throws {Panic} JobEvent unwrapStarted failed!, with an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Started, StepStarted, unwrapStarted } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStarted(Started({ job: "build" })), { job: "build" });
 * assertThrows(() => unwrapStarted(StepStarted({ job: "build", step: "compile" })), Panic, "JobEvent unwrapStarted failed!");
 * ```
 */
export function unwrapStarted(self: JobEvent): StartedEvent {
	return expectStarted(self, "JobEvent unwrapStarted failed!");
}

/**
 * Returns what the event names if it is `Started`, or `fallback`
 * otherwise.
 *
 * @param self The event to unwrap
 * @param fallback What to return if it is not `Started`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Started, StepStarted, unwrapStartedOr } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStartedOr(StepStarted({ job: "build", step: "compile" }), { job: "none" }), { job: "none" });
 * ```
 */
export function unwrapStartedOr(
	self: JobEvent,
	fallback: StartedEvent,
): StartedEvent {
	return match(self)({
		Started: (value) => value,
		StepStarted: () => fallback,
		StepSucceeded: () => fallback,
		StepFailed: () => fallback,
		Finished: () => fallback,
		Skipped: () => fallback,
		Blocked: () => fallback,
		Cancelled: () => fallback,
	});
}

/**
 * Returns what the event names if it is `Started`, or computes it from
 * the event otherwise.
 *
 * @param self The event to unwrap
 * @param fallback Computes what to return from the event, if it is not `Started`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Started, StepStarted, unwrapStartedOrElse } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStartedOrElse(StepStarted({ job: "build", step: "compile" }), () => ({ job: "none" })), { job: "none" });
 * ```
 */
export function unwrapStartedOrElse(
	self: JobEvent,
	fallback: (other: JobEvent) => StartedEvent,
): StartedEvent {
	return match(self)({
		Started: (value) => value,
		StepStarted: () => fallback(self),
		StepSucceeded: () => fallback(self),
		StepFailed: () => fallback(self),
		Finished: () => fallback(self),
		Skipped: () => fallback(self),
		Blocked: () => fallback(self),
		Cancelled: () => fallback(self),
	});
}

/**
 * Returns what the event names if it is `StepStarted`, or panics with
 * `message` otherwise.
 *
 * @param self The event to unwrap
 * @param message The panic's message if it is not `StepStarted`
 * @returns What it names
 * @throws {Panic} With `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectStepStarted, StepStarted, StepSucceeded } from "@sekhmet/job/event/mini";
 *
 * assertEquals(expectStepStarted(StepStarted({ job: "build", step: "compile" }), "must be StepStarted"), { job: "build", step: "compile" });
 * assertThrows(() => expectStepStarted(StepSucceeded({ job: "build", step: "compile" }), "must be StepStarted"), Panic, "must be StepStarted");
 * ```
 */
export function expectStepStarted(self: JobEvent, message: string): StepEvent {
	assertIsolated(self, "StepStarted", message);

	return union(self);
}

/**
 * Returns what the event names if it is `StepStarted`, or panics otherwise.
 * Prefer {@linkcode expectStepStarted}, whose message says why it should be
 * `StepStarted`.
 *
 * @param self The event to unwrap
 * @returns What it names
 * @throws {Panic} JobEvent unwrapStepStarted failed!, with an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { StepStarted, StepSucceeded, unwrapStepStarted } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStepStarted(StepStarted({ job: "build", step: "compile" })), { job: "build", step: "compile" });
 * assertThrows(() => unwrapStepStarted(StepSucceeded({ job: "build", step: "compile" })), Panic, "JobEvent unwrapStepStarted failed!");
 * ```
 */
export function unwrapStepStarted(self: JobEvent): StepEvent {
	return expectStepStarted(self, "JobEvent unwrapStepStarted failed!");
}

/**
 * Returns what the event names if it is `StepStarted`, or `fallback`
 * otherwise.
 *
 * @param self The event to unwrap
 * @param fallback What to return if it is not `StepStarted`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { StepStarted, StepSucceeded, unwrapStepStartedOr } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStepStartedOr(StepSucceeded({ job: "build", step: "compile" }), { job: "none", step: "none" }), { job: "none", step: "none" });
 * ```
 */
export function unwrapStepStartedOr(
	self: JobEvent,
	fallback: StepEvent,
): StepEvent {
	return match(self)({
		Started: () => fallback,
		StepStarted: (value) => value,
		StepSucceeded: () => fallback,
		StepFailed: () => fallback,
		Finished: () => fallback,
		Skipped: () => fallback,
		Blocked: () => fallback,
		Cancelled: () => fallback,
	});
}

/**
 * Returns what the event names if it is `StepStarted`, or computes it from
 * the event otherwise.
 *
 * @param self The event to unwrap
 * @param fallback Computes what to return from the event, if it is not `StepStarted`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { StepStarted, StepSucceeded, unwrapStepStartedOrElse } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStepStartedOrElse(StepSucceeded({ job: "build", step: "compile" }), () => ({ job: "none", step: "none" })), { job: "none", step: "none" });
 * ```
 */
export function unwrapStepStartedOrElse(
	self: JobEvent,
	fallback: (other: JobEvent) => StepEvent,
): StepEvent {
	return match(self)({
		Started: () => fallback(self),
		StepStarted: (value) => value,
		StepSucceeded: () => fallback(self),
		StepFailed: () => fallback(self),
		Finished: () => fallback(self),
		Skipped: () => fallback(self),
		Blocked: () => fallback(self),
		Cancelled: () => fallback(self),
	});
}

/**
 * Returns what the event names if it is `StepSucceeded`, or panics with
 * `message` otherwise.
 *
 * @param self The event to unwrap
 * @param message The panic's message if it is not `StepSucceeded`
 * @returns What it names
 * @throws {Panic} With `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectStepSucceeded, StepFailed, StepSucceeded } from "@sekhmet/job/event/mini";
 *
 * assertEquals(expectStepSucceeded(StepSucceeded({ job: "build", step: "compile" }), "must be StepSucceeded"), { job: "build", step: "compile" });
 * assertThrows(() => expectStepSucceeded(StepFailed({ job: "build", step: "compile", error: "exit 1" }), "must be StepSucceeded"), Panic, "must be StepSucceeded");
 * ```
 */
export function expectStepSucceeded(
	self: JobEvent,
	message: string,
): StepEvent {
	assertIsolated(self, "StepSucceeded", message);

	return union(self);
}

/**
 * Returns what the event names if it is `StepSucceeded`, or panics otherwise.
 * Prefer {@linkcode expectStepSucceeded}, whose message says why it should be
 * `StepSucceeded`.
 *
 * @param self The event to unwrap
 * @returns What it names
 * @throws {Panic} JobEvent unwrapStepSucceeded failed!, with an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { StepFailed, StepSucceeded, unwrapStepSucceeded } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStepSucceeded(StepSucceeded({ job: "build", step: "compile" })), { job: "build", step: "compile" });
 * assertThrows(() => unwrapStepSucceeded(StepFailed({ job: "build", step: "compile", error: "exit 1" })), Panic, "JobEvent unwrapStepSucceeded failed!");
 * ```
 */
export function unwrapStepSucceeded(self: JobEvent): StepEvent {
	return expectStepSucceeded(self, "JobEvent unwrapStepSucceeded failed!");
}

/**
 * Returns what the event names if it is `StepSucceeded`, or `fallback`
 * otherwise.
 *
 * @param self The event to unwrap
 * @param fallback What to return if it is not `StepSucceeded`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { StepFailed, StepSucceeded, unwrapStepSucceededOr } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStepSucceededOr(StepFailed({ job: "build", step: "compile", error: "exit 1" }), { job: "none", step: "none" }), { job: "none", step: "none" });
 * ```
 */
export function unwrapStepSucceededOr(
	self: JobEvent,
	fallback: StepEvent,
): StepEvent {
	return match(self)({
		Started: () => fallback,
		StepStarted: () => fallback,
		StepSucceeded: (value) => value,
		StepFailed: () => fallback,
		Finished: () => fallback,
		Skipped: () => fallback,
		Blocked: () => fallback,
		Cancelled: () => fallback,
	});
}

/**
 * Returns what the event names if it is `StepSucceeded`, or computes it from
 * the event otherwise.
 *
 * @param self The event to unwrap
 * @param fallback Computes what to return from the event, if it is not `StepSucceeded`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { StepFailed, StepSucceeded, unwrapStepSucceededOrElse } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStepSucceededOrElse(StepFailed({ job: "build", step: "compile", error: "exit 1" }), () => ({ job: "none", step: "none" })), { job: "none", step: "none" });
 * ```
 */
export function unwrapStepSucceededOrElse(
	self: JobEvent,
	fallback: (other: JobEvent) => StepEvent,
): StepEvent {
	return match(self)({
		Started: () => fallback(self),
		StepStarted: () => fallback(self),
		StepSucceeded: (value) => value,
		StepFailed: () => fallback(self),
		Finished: () => fallback(self),
		Skipped: () => fallback(self),
		Blocked: () => fallback(self),
		Cancelled: () => fallback(self),
	});
}

/**
 * Returns what the event names if it is `StepFailed`, or panics with
 * `message` otherwise.
 *
 * @param self The event to unwrap
 * @param message The panic's message if it is not `StepFailed`
 * @returns What it names
 * @throws {Panic} With `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { expectStepFailed, Finished, StepFailed } from "@sekhmet/job/event/mini";
 *
 * assertEquals(expectStepFailed(StepFailed({ job: "build", step: "compile", error: "exit 1" }), "must be StepFailed"), { job: "build", step: "compile", error: "exit 1" });
 * assertThrows(() => expectStepFailed(Finished({ job: "build", outcome: Succeeded(0) }), "must be StepFailed"), Panic, "must be StepFailed");
 * ```
 */
export function expectStepFailed(
	self: JobEvent,
	message: string,
): StepFailedEvent {
	assertIsolated(self, "StepFailed", message);

	return union(self);
}

/**
 * Returns what the event names if it is `StepFailed`, or panics otherwise.
 * Prefer {@linkcode expectStepFailed}, whose message says why it should be
 * `StepFailed`.
 *
 * @param self The event to unwrap
 * @returns What it names
 * @throws {Panic} JobEvent unwrapStepFailed failed!, with an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, StepFailed, unwrapStepFailed } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStepFailed(StepFailed({ job: "build", step: "compile", error: "exit 1" })), { job: "build", step: "compile", error: "exit 1" });
 * assertThrows(() => unwrapStepFailed(Finished({ job: "build", outcome: Succeeded(0) })), Panic, "JobEvent unwrapStepFailed failed!");
 * ```
 */
export function unwrapStepFailed(self: JobEvent): StepFailedEvent {
	return expectStepFailed(self, "JobEvent unwrapStepFailed failed!");
}

/**
 * Returns what the event names if it is `StepFailed`, or `fallback`
 * otherwise.
 *
 * @param self The event to unwrap
 * @param fallback What to return if it is not `StepFailed`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, StepFailed, unwrapStepFailedOr } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStepFailedOr(Finished({ job: "build", outcome: Succeeded(0) }), { job: "none", step: "none", error: undefined }), { job: "none", step: "none", error: undefined });
 * ```
 */
export function unwrapStepFailedOr(
	self: JobEvent,
	fallback: StepFailedEvent,
): StepFailedEvent {
	return match(self)({
		Started: () => fallback,
		StepStarted: () => fallback,
		StepSucceeded: () => fallback,
		StepFailed: (value) => value,
		Finished: () => fallback,
		Skipped: () => fallback,
		Blocked: () => fallback,
		Cancelled: () => fallback,
	});
}

/**
 * Returns what the event names if it is `StepFailed`, or computes it from
 * the event otherwise.
 *
 * @param self The event to unwrap
 * @param fallback Computes what to return from the event, if it is not `StepFailed`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, StepFailed, unwrapStepFailedOrElse } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapStepFailedOrElse(Finished({ job: "build", outcome: Succeeded(0) }), () => ({ job: "none", step: "none", error: undefined })), { job: "none", step: "none", error: undefined });
 * ```
 */
export function unwrapStepFailedOrElse(
	self: JobEvent,
	fallback: (other: JobEvent) => StepFailedEvent,
): StepFailedEvent {
	return match(self)({
		Started: () => fallback(self),
		StepStarted: () => fallback(self),
		StepSucceeded: () => fallback(self),
		StepFailed: (value) => value,
		Finished: () => fallback(self),
		Skipped: () => fallback(self),
		Blocked: () => fallback(self),
		Cancelled: () => fallback(self),
	});
}

/**
 * Returns what the event names if it is `Finished`, or panics with
 * `message` otherwise.
 *
 * @param self The event to unwrap
 * @param message The panic's message if it is not `Finished`
 * @returns What it names
 * @throws {Panic} With `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { expectFinished, Finished, Skipped } from "@sekhmet/job/event/mini";
 *
 * assertEquals(expectFinished(Finished({ job: "build", outcome: Succeeded(0) }), "must be Finished").job, "build");
 * assertThrows(() => expectFinished(Skipped({ job: "deploy" }), "must be Finished"), Panic, "must be Finished");
 * ```
 */
export function expectFinished(self: JobEvent, message: string): FinishedEvent {
	assertIsolated(self, "Finished", message);

	return union(self);
}

/**
 * Returns what the event names if it is `Finished`, or panics otherwise.
 * Prefer {@linkcode expectFinished}, whose message says why it should be
 * `Finished`.
 *
 * @param self The event to unwrap
 * @returns What it names
 * @throws {Panic} JobEvent unwrapFinished failed!, with an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, Skipped, unwrapFinished } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapFinished(Finished({ job: "build", outcome: Succeeded(0) })).job, "build");
 * assertThrows(() => unwrapFinished(Skipped({ job: "deploy" })), Panic, "JobEvent unwrapFinished failed!");
 * ```
 */
export function unwrapFinished(self: JobEvent): FinishedEvent {
	return expectFinished(self, "JobEvent unwrapFinished failed!");
}

/**
 * Returns what the event names if it is `Finished`, or `fallback`
 * otherwise.
 *
 * @param self The event to unwrap
 * @param fallback What to return if it is not `Finished`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, Skipped, unwrapFinishedOr } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapFinishedOr(Skipped({ job: "deploy" }), { job: "none", outcome: Succeeded(1) }).job, "none");
 * ```
 */
export function unwrapFinishedOr(
	self: JobEvent,
	fallback: FinishedEvent,
): FinishedEvent {
	return match(self)({
		Started: () => fallback,
		StepStarted: () => fallback,
		StepSucceeded: () => fallback,
		StepFailed: () => fallback,
		Finished: (value) => value,
		Skipped: () => fallback,
		Blocked: () => fallback,
		Cancelled: () => fallback,
	});
}

/**
 * Returns what the event names if it is `Finished`, or computes it from
 * the event otherwise.
 *
 * @param self The event to unwrap
 * @param fallback Computes what to return from the event, if it is not `Finished`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded } from "@sekhmet/job/end/mini";
 * import { Finished, Skipped, unwrapFinishedOrElse } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapFinishedOrElse(Skipped({ job: "deploy" }), () => ({ job: "none", outcome: Succeeded(1) })).job, "none");
 * ```
 */
export function unwrapFinishedOrElse(
	self: JobEvent,
	fallback: (other: JobEvent) => FinishedEvent,
): FinishedEvent {
	return match(self)({
		Started: () => fallback(self),
		StepStarted: () => fallback(self),
		StepSucceeded: () => fallback(self),
		StepFailed: () => fallback(self),
		Finished: (value) => value,
		Skipped: () => fallback(self),
		Blocked: () => fallback(self),
		Cancelled: () => fallback(self),
	});
}

/**
 * Returns what the event names if it is `Skipped`, or panics with
 * `message` otherwise.
 *
 * @param self The event to unwrap
 * @param message The panic's message if it is not `Skipped`
 * @returns What it names
 * @throws {Panic} With `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Blocked, expectSkipped, Skipped } from "@sekhmet/job/event/mini";
 *
 * assertEquals(expectSkipped(Skipped({ job: "deploy" }), "must be Skipped"), { job: "deploy" });
 * assertThrows(() => expectSkipped(Blocked({ job: "deploy", blockedBy: ["build"] }), "must be Skipped"), Panic, "must be Skipped");
 * ```
 */
export function expectSkipped(self: JobEvent, message: string): SkippedEvent {
	assertIsolated(self, "Skipped", message);

	return union(self);
}

/**
 * Returns what the event names if it is `Skipped`, or panics otherwise.
 * Prefer {@linkcode expectSkipped}, whose message says why it should be
 * `Skipped`.
 *
 * @param self The event to unwrap
 * @returns What it names
 * @throws {Panic} JobEvent unwrapSkipped failed!, with an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Blocked, Skipped, unwrapSkipped } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapSkipped(Skipped({ job: "deploy" })), { job: "deploy" });
 * assertThrows(() => unwrapSkipped(Blocked({ job: "deploy", blockedBy: ["build"] })), Panic, "JobEvent unwrapSkipped failed!");
 * ```
 */
export function unwrapSkipped(self: JobEvent): SkippedEvent {
	return expectSkipped(self, "JobEvent unwrapSkipped failed!");
}

/**
 * Returns what the event names if it is `Skipped`, or `fallback`
 * otherwise.
 *
 * @param self The event to unwrap
 * @param fallback What to return if it is not `Skipped`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Skipped, unwrapSkippedOr } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapSkippedOr(Blocked({ job: "deploy", blockedBy: ["build"] }), { job: "none" }), { job: "none" });
 * ```
 */
export function unwrapSkippedOr(
	self: JobEvent,
	fallback: SkippedEvent,
): SkippedEvent {
	return match(self)({
		Started: () => fallback,
		StepStarted: () => fallback,
		StepSucceeded: () => fallback,
		StepFailed: () => fallback,
		Finished: () => fallback,
		Skipped: (value) => value,
		Blocked: () => fallback,
		Cancelled: () => fallback,
	});
}

/**
 * Returns what the event names if it is `Skipped`, or computes it from
 * the event otherwise.
 *
 * @param self The event to unwrap
 * @param fallback Computes what to return from the event, if it is not `Skipped`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Skipped, unwrapSkippedOrElse } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapSkippedOrElse(Blocked({ job: "deploy", blockedBy: ["build"] }), () => ({ job: "none" })), { job: "none" });
 * ```
 */
export function unwrapSkippedOrElse(
	self: JobEvent,
	fallback: (other: JobEvent) => SkippedEvent,
): SkippedEvent {
	return match(self)({
		Started: () => fallback(self),
		StepStarted: () => fallback(self),
		StepSucceeded: () => fallback(self),
		StepFailed: () => fallback(self),
		Finished: () => fallback(self),
		Skipped: (value) => value,
		Blocked: () => fallback(self),
		Cancelled: () => fallback(self),
	});
}

/**
 * Returns what the event names if it is `Blocked`, or panics with
 * `message` otherwise.
 *
 * @param self The event to unwrap
 * @param message The panic's message if it is not `Blocked`
 * @returns What it names
 * @throws {Panic} With `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Blocked, Cancelled, expectBlocked } from "@sekhmet/job/event/mini";
 *
 * assertEquals(expectBlocked(Blocked({ job: "deploy", blockedBy: ["build"] }), "must be Blocked"), { job: "deploy", blockedBy: ["build"] });
 * assertThrows(() => expectBlocked(Cancelled({ job: "deploy" }), "must be Blocked"), Panic, "must be Blocked");
 * ```
 */
export function expectBlocked(self: JobEvent, message: string): BlockedEvent {
	assertIsolated(self, "Blocked", message);

	return union(self);
}

/**
 * Returns what the event names if it is `Blocked`, or panics otherwise.
 * Prefer {@linkcode expectBlocked}, whose message says why it should be
 * `Blocked`.
 *
 * @param self The event to unwrap
 * @returns What it names
 * @throws {Panic} JobEvent unwrapBlocked failed!, with an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Blocked, Cancelled, unwrapBlocked } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapBlocked(Blocked({ job: "deploy", blockedBy: ["build"] })), { job: "deploy", blockedBy: ["build"] });
 * assertThrows(() => unwrapBlocked(Cancelled({ job: "deploy" })), Panic, "JobEvent unwrapBlocked failed!");
 * ```
 */
export function unwrapBlocked(self: JobEvent): BlockedEvent {
	return expectBlocked(self, "JobEvent unwrapBlocked failed!");
}

/**
 * Returns what the event names if it is `Blocked`, or `fallback`
 * otherwise.
 *
 * @param self The event to unwrap
 * @param fallback What to return if it is not `Blocked`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Cancelled, unwrapBlockedOr } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapBlockedOr(Cancelled({ job: "deploy" }), { job: "none", blockedBy: [] }), { job: "none", blockedBy: [] });
 * ```
 */
export function unwrapBlockedOr(
	self: JobEvent,
	fallback: BlockedEvent,
): BlockedEvent {
	return match(self)({
		Started: () => fallback,
		StepStarted: () => fallback,
		StepSucceeded: () => fallback,
		StepFailed: () => fallback,
		Finished: () => fallback,
		Skipped: () => fallback,
		Blocked: (value) => value,
		Cancelled: () => fallback,
	});
}

/**
 * Returns what the event names if it is `Blocked`, or computes it from
 * the event otherwise.
 *
 * @param self The event to unwrap
 * @param fallback Computes what to return from the event, if it is not `Blocked`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Cancelled, unwrapBlockedOrElse } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapBlockedOrElse(Cancelled({ job: "deploy" }), () => ({ job: "none", blockedBy: [] })), { job: "none", blockedBy: [] });
 * ```
 */
export function unwrapBlockedOrElse(
	self: JobEvent,
	fallback: (other: JobEvent) => BlockedEvent,
): BlockedEvent {
	return match(self)({
		Started: () => fallback(self),
		StepStarted: () => fallback(self),
		StepSucceeded: () => fallback(self),
		StepFailed: () => fallback(self),
		Finished: () => fallback(self),
		Skipped: () => fallback(self),
		Blocked: (value) => value,
		Cancelled: () => fallback(self),
	});
}

/**
 * Returns what the event names if it is `Cancelled`, or panics with
 * `message` otherwise.
 *
 * @param self The event to unwrap
 * @param message The panic's message if it is not `Cancelled`
 * @returns What it names
 * @throws {Panic} With `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Cancelled, expectCancelled, Started } from "@sekhmet/job/event/mini";
 *
 * assertEquals(expectCancelled(Cancelled({ job: "deploy" }), "must be Cancelled"), { job: "deploy" });
 * assertThrows(() => expectCancelled(Started({ job: "build" }), "must be Cancelled"), Panic, "must be Cancelled");
 * ```
 */
export function expectCancelled(
	self: JobEvent,
	message: string,
): CancelledEvent {
	assertIsolated(self, "Cancelled", message);

	return union(self);
}

/**
 * Returns what the event names if it is `Cancelled`, or panics otherwise.
 * Prefer {@linkcode expectCancelled}, whose message says why it should be
 * `Cancelled`.
 *
 * @param self The event to unwrap
 * @returns What it names
 * @throws {Panic} JobEvent unwrapCancelled failed!, with an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Cancelled, Started, unwrapCancelled } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapCancelled(Cancelled({ job: "deploy" })), { job: "deploy" });
 * assertThrows(() => unwrapCancelled(Started({ job: "build" })), Panic, "JobEvent unwrapCancelled failed!");
 * ```
 */
export function unwrapCancelled(self: JobEvent): CancelledEvent {
	return expectCancelled(self, "JobEvent unwrapCancelled failed!");
}

/**
 * Returns what the event names if it is `Cancelled`, or `fallback`
 * otherwise.
 *
 * @param self The event to unwrap
 * @param fallback What to return if it is not `Cancelled`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cancelled, Started, unwrapCancelledOr } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapCancelledOr(Started({ job: "build" }), { job: "none" }), { job: "none" });
 * ```
 */
export function unwrapCancelledOr(
	self: JobEvent,
	fallback: CancelledEvent,
): CancelledEvent {
	return match(self)({
		Started: () => fallback,
		StepStarted: () => fallback,
		StepSucceeded: () => fallback,
		StepFailed: () => fallback,
		Finished: () => fallback,
		Skipped: () => fallback,
		Blocked: () => fallback,
		Cancelled: (value) => value,
	});
}

/**
 * Returns what the event names if it is `Cancelled`, or computes it from
 * the event otherwise.
 *
 * @param self The event to unwrap
 * @param fallback Computes what to return from the event, if it is not `Cancelled`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cancelled, Started, unwrapCancelledOrElse } from "@sekhmet/job/event/mini";
 *
 * assertEquals(unwrapCancelledOrElse(Started({ job: "build" }), () => ({ job: "none" })), { job: "none" });
 * ```
 */
export function unwrapCancelledOrElse(
	self: JobEvent,
	fallback: (other: JobEvent) => CancelledEvent,
): CancelledEvent {
	return match(self)({
		Started: () => fallback(self),
		StepStarted: () => fallback(self),
		StepSucceeded: () => fallback(self),
		StepFailed: () => fallback(self),
		Finished: () => fallback(self),
		Skipped: () => fallback(self),
		Blocked: () => fallback(self),
		Cancelled: (value) => value,
	});
}

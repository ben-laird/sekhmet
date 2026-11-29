/**
 * Testing a breaker event: `isSuccess`, `isFailure`, `isProbe`, `isTrial`
 * and `isRelease`, with an `…And` form for the three that hold an admission.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Admission, BreakerEvent, BreakerEventVariants } from "./core.ts";

/**
 * Checks whether an event is a call's success.
 *
 * Narrows the variant, so its admission can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `success`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSuccess, probe, success } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isSuccess(success({ through: "closed", generation: 0 })), true);
 * assertEquals(isSuccess(probe()), false);
 * ```
 */
export function isSuccess(
	self: BreakerEvent,
): self is Enum<Isolate<BreakerEventVariants, "success">> & BreakerEvent {
	return isolate(self, "success");
}

/**
 * Checks whether an event is a call's success, with an admission that
 * satisfies a predicate.
 *
 * On an event already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the event as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests the admission
 * @returns Whether it is `success` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSuccessAnd, success } from "@sekhmet/breaker/event/mini";
 *
 * const event = success({ through: "trial", generation: 5 });
 * assertEquals(isSuccessAnd(event, ({ through }) => through === "trial"), true);
 * ```
 */
export function isSuccessAnd(
	self: Enum<Isolate<BreakerEventVariants, "success">> & BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean;
/**
 * Checks whether an event is `success`, with an admission that satisfies a
 * predicate, narrowing the variant when it is: the form for an event not
 * yet narrowed to `success`.
 *
 * @param self The event to check
 * @param predicate Tests the admission
 * @returns Whether it is `success` and the predicate holds
 */
export function isSuccessAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): self is Enum<Isolate<BreakerEventVariants, "success">> & BreakerEvent;
export function isSuccessAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean {
	return isolateAnd(self, "success", predicate);
}

/**
 * Checks whether an event is a call's failure (or panic).
 *
 * Narrows the variant, so its admission can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `failure`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { failure, isFailure, trial } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isFailure(failure({ through: "closed", generation: 0 })), true);
 * assertEquals(isFailure(trial()), false);
 * ```
 */
export function isFailure(
	self: BreakerEvent,
): self is Enum<Isolate<BreakerEventVariants, "failure">> & BreakerEvent {
	return isolate(self, "failure");
}

/**
 * Checks whether an event is a call's failure, with an admission that
 * satisfies a predicate.
 *
 * On an event already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the event as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests the admission
 * @returns Whether it is `failure` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { failure, isFailureAnd } from "@sekhmet/breaker/event/mini";
 *
 * const event = failure({ through: "closed", generation: 2 });
 * assertEquals(isFailureAnd(event, ({ through }) => through === "trial"), false);
 * ```
 */
export function isFailureAnd(
	self: Enum<Isolate<BreakerEventVariants, "failure">> & BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean;
/**
 * Checks whether an event is `failure`, with an admission that satisfies a
 * predicate, narrowing the variant when it is: the form for an event not
 * yet narrowed to `failure`.
 *
 * @param self The event to check
 * @param predicate Tests the admission
 * @returns Whether it is `failure` and the predicate holds
 */
export function isFailureAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): self is Enum<Isolate<BreakerEventVariants, "failure">> & BreakerEvent;
export function isFailureAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean {
	return isolateAnd(self, "failure", predicate);
}

/**
 * Checks whether an event is a probe.
 *
 * @param self The event to check
 * @returns Whether it is `probe`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isProbe, probe, trial } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isProbe(probe()), true);
 * assertEquals(isProbe(trial()), false);
 * ```
 */
export function isProbe(
	self: BreakerEvent,
): self is Enum<Isolate<BreakerEventVariants, "probe">> & BreakerEvent {
	return isolate(self, "probe");
}

/**
 * Checks whether an event asks for a trial.
 *
 * @param self The event to check
 * @returns Whether it is `trial`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isTrial, probe, trial } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isTrial(trial()), true);
 * assertEquals(isTrial(probe()), false);
 * ```
 */
export function isTrial(
	self: BreakerEvent,
): self is Enum<Isolate<BreakerEventVariants, "trial">> & BreakerEvent {
	return isolate(self, "trial");
}

/**
 * Checks whether an event releases the trial slot of a call whose report
 * panicked.
 *
 * Narrows the variant, so its admission can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `release`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isRelease, release, trial } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isRelease(release({ through: "trial", generation: 5 })), true);
 * assertEquals(isRelease(trial()), false);
 * ```
 */
export function isRelease(
	self: BreakerEvent,
): self is Enum<Isolate<BreakerEventVariants, "release">> & BreakerEvent {
	return isolate(self, "release");
}

/**
 * Checks whether an event is a `release`, with an admission that satisfies
 * a predicate.
 *
 * On an event already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the event as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests the admission
 * @returns Whether it is `release` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isReleaseAnd, release } from "@sekhmet/breaker/event/mini";
 *
 * const event = release({ through: "trial", generation: 5 });
 * assertEquals(isReleaseAnd(event, ({ through }) => through === "trial"), true);
 * ```
 */
export function isReleaseAnd(
	self: Enum<Isolate<BreakerEventVariants, "release">> & BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean;
/**
 * Checks whether an event is `release`, with an admission that satisfies a
 * predicate, narrowing the variant when it is: the form for an event not
 * yet narrowed to `release`.
 *
 * @param self The event to check
 * @param predicate Tests the admission
 * @returns Whether it is `release` and the predicate holds
 */
export function isReleaseAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): self is Enum<Isolate<BreakerEventVariants, "release">> & BreakerEvent;
export function isReleaseAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean {
	return isolateAnd(self, "release", predicate);
}

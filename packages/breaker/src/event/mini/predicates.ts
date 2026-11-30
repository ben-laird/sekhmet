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
 * @returns Whether it is `Success`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSuccess, Probe, Success } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isSuccess(Success({ through: "closed", generation: 0 })), true);
 * assertEquals(isSuccess(Probe()), false);
 * ```
 */
export function isSuccess(
	self: BreakerEvent,
): self is Enum<Isolate<BreakerEventVariants, "Success">> & BreakerEvent {
	return isolate(self, "Success");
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
 * @returns Whether it is `Success` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSuccessAnd, Success } from "@sekhmet/breaker/event/mini";
 *
 * const event = Success({ through: "trial", generation: 5 });
 * assertEquals(isSuccessAnd(event, ({ through }) => through === "trial"), true);
 * ```
 */
export function isSuccessAnd(
	self: Enum<Isolate<BreakerEventVariants, "Success">> & BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean;
/**
 * Checks whether an event is `Success`, with an admission that satisfies a
 * predicate, narrowing the variant when it is: the form for an event not
 * yet narrowed to `Success`.
 *
 * @param self The event to check
 * @param predicate Tests the admission
 * @returns Whether it is `Success` and the predicate holds
 */
export function isSuccessAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): self is Enum<Isolate<BreakerEventVariants, "Success">> & BreakerEvent;
export function isSuccessAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean {
	return isolateAnd(self, "Success", predicate);
}

/**
 * Checks whether an event is a call's failure (or panic).
 *
 * Narrows the variant, so its admission can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `Failure`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failure, isFailure, Trial } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isFailure(Failure({ through: "closed", generation: 0 })), true);
 * assertEquals(isFailure(Trial()), false);
 * ```
 */
export function isFailure(
	self: BreakerEvent,
): self is Enum<Isolate<BreakerEventVariants, "Failure">> & BreakerEvent {
	return isolate(self, "Failure");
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
 * @returns Whether it is `Failure` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failure, isFailureAnd } from "@sekhmet/breaker/event/mini";
 *
 * const event = Failure({ through: "closed", generation: 2 });
 * assertEquals(isFailureAnd(event, ({ through }) => through === "trial"), false);
 * ```
 */
export function isFailureAnd(
	self: Enum<Isolate<BreakerEventVariants, "Failure">> & BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean;
/**
 * Checks whether an event is `Failure`, with an admission that satisfies a
 * predicate, narrowing the variant when it is: the form for an event not
 * yet narrowed to `Failure`.
 *
 * @param self The event to check
 * @param predicate Tests the admission
 * @returns Whether it is `Failure` and the predicate holds
 */
export function isFailureAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): self is Enum<Isolate<BreakerEventVariants, "Failure">> & BreakerEvent;
export function isFailureAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean {
	return isolateAnd(self, "Failure", predicate);
}

/**
 * Checks whether an event is a probe.
 *
 * @param self The event to check
 * @returns Whether it is `Probe`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isProbe, Probe, Trial } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isProbe(Probe()), true);
 * assertEquals(isProbe(Trial()), false);
 * ```
 */
export function isProbe(
	self: BreakerEvent,
): self is Enum<Isolate<BreakerEventVariants, "Probe">> & BreakerEvent {
	return isolate(self, "Probe");
}

/**
 * Checks whether an event asks for a trial.
 *
 * @param self The event to check
 * @returns Whether it is `Trial`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isTrial, Probe, Trial } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isTrial(Trial()), true);
 * assertEquals(isTrial(Probe()), false);
 * ```
 */
export function isTrial(
	self: BreakerEvent,
): self is Enum<Isolate<BreakerEventVariants, "Trial">> & BreakerEvent {
	return isolate(self, "Trial");
}

/**
 * Checks whether an event releases the trial slot of a call whose report
 * panicked.
 *
 * Narrows the variant, so its admission can be read directly.
 *
 * @param self The event to check
 * @returns Whether it is `Release`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isRelease, Release, Trial } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isRelease(Release({ through: "trial", generation: 5 })), true);
 * assertEquals(isRelease(Trial()), false);
 * ```
 */
export function isRelease(
	self: BreakerEvent,
): self is Enum<Isolate<BreakerEventVariants, "Release">> & BreakerEvent {
	return isolate(self, "Release");
}

/**
 * Checks whether an event is a `Release`, with an admission that satisfies
 * a predicate.
 *
 * On an event already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the event as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The event to check
 * @param predicate Tests the admission
 * @returns Whether it is `Release` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isReleaseAnd, Release } from "@sekhmet/breaker/event/mini";
 *
 * const event = Release({ through: "trial", generation: 5 });
 * assertEquals(isReleaseAnd(event, ({ through }) => through === "trial"), true);
 * ```
 */
export function isReleaseAnd(
	self: Enum<Isolate<BreakerEventVariants, "Release">> & BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean;
/**
 * Checks whether an event is `Release`, with an admission that satisfies a
 * predicate, narrowing the variant when it is: the form for an event not
 * yet narrowed to `Release`.
 *
 * @param self The event to check
 * @param predicate Tests the admission
 * @returns Whether it is `Release` and the predicate holds
 */
export function isReleaseAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): self is Enum<Isolate<BreakerEventVariants, "Release">> & BreakerEvent;
export function isReleaseAnd(
	self: BreakerEvent,
	predicate: (admitted: Admission) => boolean,
): boolean {
	return isolateAnd(self, "Release", predicate);
}

/**
 * The {@linkcode BreakerEvent} class and its `success`, `failure`, `probe`,
 * `trial` and `release` constructors.
 *
 * @module
 */

import {
	Enum,
	type Isolate,
	isolate,
	type Kinds,
	type Split,
} from "@sekhmet/enum/core/mini";
import { unreachable } from "@sekhmet/workflow/unreachable";

/**
 * How a call got through the breaker, and when: `through` an ordinary
 * `Closed` breaker or as the one `HalfOpen` trial, at the machine's
 * `generation`. Its result carries it, so a call let through while closed
 * is never taken for the trial, and one let through in an earlier closed
 * era doesn't count in a later one.
 */
export interface Admission {
	/** `"closed"` for an ordinary call, `"trial"` for the half-open trial */
	readonly through: "closed" | "trial";
	/** The machine's generation when the call was let through */
	readonly generation: number;
}

/**
 * The variants of a {@linkcode BreakerEvent}, for type-level work on them.
 */
export type BreakerEventVariants = Split<{
	/** A call let through as `admitted` succeeded. */
	success: [admitted: Admission];
	/** A call let through as `admitted` failed (or panicked). */
	failure: [admitted: Admission];
	/** An open breaker is asked whether a trial may run yet. */
	probe: [];
	/** A half-open breaker is asked to let one trial through. */
	trial: [];
	/**
	 * A call let through as `admitted` panicked while its result was being
	 * reported, so its trial slot is released.
	 */
	release: [admitted: Admission];
}>;

/**
 * An event a breaker's machine is sent: `success(admitted)` or
 * `failure(admitted)`, the result of a call let through as `admitted`;
 * `probe()`, asking an open breaker whether a trial may run yet;
 * `trial()`, asking a half-open breaker to let one trial through; or
 * `release(admitted)`, freeing the trial slot of a call whose report
 * panicked, without reading the clock or a rule.
 *
 * Each constructor returns its own variant, so an event can be sent from a
 * narrowed snapshot (`sendFrom`), whose state accepts only some kinds.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { type BreakerEvent, success } from "@sekhmet/breaker/event/mini";
 *
 * const event: BreakerEvent = success({ through: "trial", generation: 5 });
 * const line = match(event)({
 * 	success: ({ through }) => `${through} call succeeded`,
 * 	failure: ({ through }) => `${through} call failed`,
 * 	probe: () => "probe",
 * 	trial: () => "trial",
 * 	release: ({ through }) => `${through} call released`,
 * });
 *
 * assertEquals(line, "trial call succeeded");
 * ```
 */
export class BreakerEvent extends Enum<BreakerEventVariants> {}

/** A new event, narrowed to the variant it was built as. */
function narrowed<K extends Kinds<BreakerEventVariants>>({
	kind,
	event,
}: {
	readonly kind: K;
	readonly event: BreakerEvent;
}): Enum<Isolate<BreakerEventVariants, K>> & BreakerEvent {
	if (!isolate(event, kind)) unreachable();
	return event;
}

/**
 * A call let through as `admitted` succeeded.
 *
 * @param admitted How the call got through
 * @returns The `success` event, narrowed to its variant
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSuccess, success } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isSuccess(success({ through: "closed", generation: 0 })), true);
 * ```
 */
export function success(
	admitted: Admission,
): Enum<Isolate<BreakerEventVariants, "success">> & BreakerEvent {
	return narrowed({
		kind: "success",
		event: new BreakerEvent("success", admitted),
	});
}

/**
 * A call let through as `admitted` failed, or panicked.
 *
 * @param admitted How the call got through
 * @returns The `failure` event, narrowed to its variant
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { failure, isFailure } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isFailure(failure({ through: "closed", generation: 0 })), true);
 * ```
 */
export function failure(
	admitted: Admission,
): Enum<Isolate<BreakerEventVariants, "failure">> & BreakerEvent {
	return narrowed({
		kind: "failure",
		event: new BreakerEvent("failure", admitted),
	});
}

/**
 * Asks an open breaker whether a trial may run yet.
 *
 * @returns The `probe` event, narrowed to its variant
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isProbe, probe } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isProbe(probe()), true);
 * ```
 */
export function probe(): Enum<Isolate<BreakerEventVariants, "probe">> &
	BreakerEvent {
	return narrowed({ kind: "probe", event: new BreakerEvent("probe") });
}

/**
 * Asks a half-open breaker to let one trial through.
 *
 * @returns The `trial` event, narrowed to its variant
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isTrial, trial } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isTrial(trial()), true);
 * ```
 */
export function trial(): Enum<Isolate<BreakerEventVariants, "trial">> &
	BreakerEvent {
	return narrowed({ kind: "trial", event: new BreakerEvent("trial") });
}

/**
 * Frees the trial slot of a call let through as `admitted` whose result
 * panicked while being reported (a clock or rule that threw). A half-open
 * breaker goes back to no trial in flight; no other state takes it. It
 * reads neither the clock nor a rule, so it can't panic the same way.
 *
 * @param admitted How the call got through
 * @returns The `release` event, narrowed to its variant
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isRelease, release } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isRelease(release({ through: "trial", generation: 5 })), true);
 * ```
 */
export function release(
	admitted: Admission,
): Enum<Isolate<BreakerEventVariants, "release">> & BreakerEvent {
	return narrowed({
		kind: "release",
		event: new BreakerEvent("release", admitted),
	});
}

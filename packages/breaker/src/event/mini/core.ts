/**
 * The {@linkcode BreakerEvent} class and its `Success`, `Failure`, `Probe`,
 * `Trial` and `Release` constructors.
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
	Success: [admitted: Admission];
	/** A call let through as `admitted` failed (or panicked). */
	Failure: [admitted: Admission];
	/** An open breaker is asked whether a trial may run yet. */
	Probe: [];
	/** A half-open breaker is asked to let one trial through. */
	Trial: [];
	/**
	 * A call let through as `admitted` panicked while its result was being
	 * reported, so its trial slot is released.
	 */
	Release: [admitted: Admission];
}>;

/**
 * An event a breaker's machine is sent: `Success(admitted)` or
 * `Failure(admitted)`, the result of a call let through as `admitted`;
 * `Probe()`, asking an open breaker whether a trial may run yet;
 * `Trial()`, asking a half-open breaker to let one trial through; or
 * `Release(admitted)`, freeing the trial slot of a call whose report
 * panicked, without reading the clock or a rule.
 *
 * Each constructor returns its own variant, so an event can be sent from a
 * narrowed snapshot (`sendFrom`), whose state accepts only some kinds.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { type BreakerEvent, Success } from "@sekhmet/breaker/event/mini";
 *
 * const event: BreakerEvent = Success({ through: "trial", generation: 5 });
 * const line = match(event)({
 * 	Success: ({ through }) => `${through} call succeeded`,
 * 	Failure: ({ through }) => `${through} call failed`,
 * 	Probe: () => "probe",
 * 	Trial: () => "trial",
 * 	Release: ({ through }) => `${through} call released`,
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
 * @returns The `Success` event, narrowed to its variant
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSuccess, Success } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isSuccess(Success({ through: "closed", generation: 0 })), true);
 * ```
 */
export function Success(
	admitted: Admission,
): Enum<Isolate<BreakerEventVariants, "Success">> & BreakerEvent {
	return narrowed({
		kind: "Success",
		event: new BreakerEvent("Success", admitted),
	});
}

/**
 * A call let through as `admitted` failed, or panicked.
 *
 * @param admitted How the call got through
 * @returns The `Failure` event, narrowed to its variant
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failure, isFailure } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isFailure(Failure({ through: "closed", generation: 0 })), true);
 * ```
 */
export function Failure(
	admitted: Admission,
): Enum<Isolate<BreakerEventVariants, "Failure">> & BreakerEvent {
	return narrowed({
		kind: "Failure",
		event: new BreakerEvent("Failure", admitted),
	});
}

/**
 * Asks an open breaker whether a trial may run yet.
 *
 * @returns The `Probe` event, narrowed to its variant
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isProbe, Probe } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isProbe(Probe()), true);
 * ```
 */
export function Probe(): Enum<Isolate<BreakerEventVariants, "Probe">> &
	BreakerEvent {
	return narrowed({ kind: "Probe", event: new BreakerEvent("Probe") });
}

/**
 * Asks a half-open breaker to let one trial through.
 *
 * @returns The `Trial` event, narrowed to its variant
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isTrial, Trial } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isTrial(Trial()), true);
 * ```
 */
export function Trial(): Enum<Isolate<BreakerEventVariants, "Trial">> &
	BreakerEvent {
	return narrowed({ kind: "Trial", event: new BreakerEvent("Trial") });
}

/**
 * Frees the trial slot of a call let through as `admitted` whose result
 * panicked while being reported (a clock or rule that threw). A half-open
 * breaker goes back to no trial in flight; no other state takes it. It
 * reads neither the clock nor a rule, so it can't panic the same way.
 *
 * @param admitted How the call got through
 * @returns The `Release` event, narrowed to its variant
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isRelease, Release } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(isRelease(Release({ through: "trial", generation: 5 })), true);
 * ```
 */
export function Release(
	admitted: Admission,
): Enum<Isolate<BreakerEventVariants, "Release">> & BreakerEvent {
	return narrowed({
		kind: "Release",
		event: new BreakerEvent("Release", admitted),
	});
}

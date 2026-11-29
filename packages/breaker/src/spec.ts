/**
 * The breaker as a machine: what each state accepts and why it refuses
 * ({@linkcode BreakerSpec}), over the `BreakerState` and `BreakerEvent`
 * enums.
 *
 * @module
 */

import type { Spec } from "@sekhmet/machine";
import type { BreakerEventVariants } from "./event/mini/core.ts";
import type { BreakerStateVariants } from "./state/mini/core.ts";

/**
 * Why a breaker refused an event its state accepts: `"cooling down"` (a
 * probe before the probe rule allows one), `"trial in flight"` (a second
 * trial), `"not the trial"` (the result of a call let through while
 * closed, arriving while half open) or `"earlier era"` (the result of a
 * call let through before the current closed era began).
 */
export type BreakerRefusal =
	| "cooling down"
	| "trial in flight"
	| "not the trial"
	| "earlier era";
// {}

/** The breaker's machine spec. */
export type BreakerSpec = Spec<
	BreakerStateVariants,
	BreakerEventVariants,
	{
		Closed: "success" | "failure";
		Open: "probe";
		HalfOpen: "trial" | "success" | "failure" | "release";
	},
	BreakerRefusal
>;

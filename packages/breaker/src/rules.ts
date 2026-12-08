/**
 * The breaker's seams: the {@linkcode Clock}, the {@linkcode TripRule}
 * (should `Closed` open?) and the {@linkcode ProbeRule} (may `Open` try a
 * trial?), and the v1 rules, {@linkcode consecutiveFailures} and
 * {@linkcode cooldown}.
 *
 * @module
 */

/**
 * The current time, in milliseconds. A parameter, never `Date.now()`, so a
 * test passes a fake one.
 */
export type Clock = () => number;

/** What a {@linkcode TripRule} is shown: the closed breaker's count. */
export interface ClosedWindow {
	/** Consecutive failures, counting the one just reported */
	readonly failures: number;
}

/** Should a closed breaker open, after a failure? */
export type TripRule = (closed: ClosedWindow) => boolean;

/** What a {@linkcode ProbeRule} is shown: when it opened, and the time now. */
export interface OpenWindow {
	/** When the breaker opened */
	readonly since: number;
	/** The time now, by the breaker's clock */
	readonly now: number;
}

/** May an open breaker let a trial through now? */
export type ProbeRule = (open: OpenWindow) => boolean;

/**
 * The v1 trip rule: open after `threshold` failures in a row.
 *
 * @param threshold How many consecutive failures open the breaker
 * @returns The rule
 *
 * @example
 * ```ts
 * import { consecutiveFailures } from "@sekhmet/breaker";
 * import { assertEquals } from "@std/assert";
 *
 * const trips = consecutiveFailures(3);
 * assertEquals([trips({ failures: 2 }), trips({ failures: 3 })], [false, true]);
 * ```
 */
export function consecutiveFailures(threshold: number): TripRule {
	return ({ failures }) => failures >= threshold;
}

/**
 * The v1 probe rule: let a trial through once `ms` have passed since the
 * breaker opened.
 *
 * @param ms How long the breaker stays open
 * @returns The rule
 *
 * @example
 * ```ts
 * import { cooldown } from "@sekhmet/breaker";
 * import { assertEquals } from "@std/assert";
 *
 * const probes = cooldown(500);
 * assertEquals(
 * 	[probes({ since: 0, now: 499 }), probes({ since: 0, now: 500 })],
 * 	[false, true],
 * );
 * ```
 */
export function cooldown(ms: number): ProbeRule {
	return ({ since, now }) => now - since >= ms;
}

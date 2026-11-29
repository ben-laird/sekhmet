/**
 * The {@linkcode BreakerState} class and its `Closed`, `Open` and
 * `HalfOpen` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * What a closed breaker holds: its failures in a row, and its **era**, the
 * machine generation it closed at (`0` for a new breaker). A result whose
 * call was let through before the era began doesn't count in it.
 */
export interface ClosedCount {
	/** Consecutive failures counted in this era */
	readonly failures: number;
	/** The machine generation this closed era began at */
	readonly era: number;
}

/**
 * The variants of a {@linkcode BreakerState}, for type-level work on them.
 */
type Variants = Split<{
	/** Calls go through; `failures` in a row so far, in this `era`. */
	Closed: [closed: ClosedCount];
	/** Calls are turned away; opened at `since`, by the clock. */
	Open: [since: number];
	/** One trial call at a time probes the dependency; `trials` in flight. */
	HalfOpen: [trials: number];
}>;

export type { Variants as BreakerStateVariants };

/**
 * A snapshot of a breaker's state: `Closed({ failures, era })`,
 * `Open(since)` or `HalfOpen(trials)`. It never changes, so narrowing it is
 * always sound.
 *
 * An **open** breaker blocks calls (the electrical sense of "open"); what a
 * guard answers while it does is a `FailureMode`, whose `FailedOpen` lets
 * the caller through (the security sense).
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { type BreakerState, Open } from "@sekhmet/breaker/state/mini";
 *
 * const state: BreakerState = Open(1_000);
 * const line = match(state)({
 * 	Closed: ({ failures }) => `closed, ${failures} failures`,
 * 	Open: (since) => `open since ${since}`,
 * 	HalfOpen: (trials) => `half open, ${trials} in flight`,
 * });
 *
 * assertEquals(line, "open since 1000");
 * ```
 */
export class BreakerState extends Enum<Variants> {}

/**
 * A closed breaker, with `failures` in a row so far in the era that began at
 * generation `era`.
 *
 * @param closed Consecutive failures counted, and the era they count in
 * @returns The `Closed` snapshot
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, isClosed } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(isClosed(Closed({ failures: 0, era: 0 })), true);
 * ```
 */
export function Closed(closed: ClosedCount): BreakerState {
	return new BreakerState("Closed", closed);
}

/**
 * An open breaker, opened at `since`.
 *
 * @param since When it opened, by the breaker's clock
 * @returns The `Open` snapshot
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOpen, Open } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(isOpen(Open(1_000)), true);
 * ```
 */
export function Open(since: number): BreakerState {
	return new BreakerState("Open", since);
}

/**
 * A half-open breaker, with `trials` in flight.
 *
 * @param trials Trial calls in flight (zero or one)
 * @returns The `HalfOpen` snapshot
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { HalfOpen, isHalfOpen } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(isHalfOpen(HalfOpen(1)), true);
 * ```
 */
export function HalfOpen(trials: number): BreakerState {
	return new BreakerState("HalfOpen", trials);
}

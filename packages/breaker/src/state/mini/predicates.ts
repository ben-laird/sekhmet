/**
 * Testing a breaker's snapshot: `isClosed`, `isOpen` and `isHalfOpen`,
 * each with an `…And` form that also tests the value it holds.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type {
	BreakerState,
	BreakerStateVariants,
	ClosedCount,
} from "./core.ts";

/**
 * Checks whether a snapshot is of a closed breaker.
 *
 * Narrows the variant, so its count can be read directly.
 *
 * @param self The snapshot to check
 * @returns Whether it is `Closed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, isClosed, Open } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(isClosed(Closed({ failures: 0, era: 0 })), true);
 * assertEquals(isClosed(Open(1_000)), false);
 * ```
 */
export function isClosed(
	self: BreakerState,
): self is Enum<Isolate<BreakerStateVariants, "Closed">> & BreakerState {
	return isolate(self, "Closed");
}

/**
 * Checks whether a snapshot is of a closed breaker, with a count that
 * satisfies a predicate.
 *
 * On a snapshot already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the snapshot as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The snapshot to check
 * @param predicate Tests the count
 * @returns Whether it is `Closed` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, isClosedAnd } from "@sekhmet/breaker/state/mini";
 *
 * const state = Closed({ failures: 2, era: 0 });
 * assertEquals(isClosedAnd(state, ({ failures }) => failures > 1), true);
 * ```
 */
export function isClosedAnd(
	self: Enum<Isolate<BreakerStateVariants, "Closed">> & BreakerState,
	predicate: (closed: ClosedCount) => boolean,
): boolean;
/**
 * Checks whether a snapshot is `Closed`, with a count that satisfies a
 * predicate, narrowing the variant when it is: the form for a snapshot not
 * yet narrowed to `Closed`.
 *
 * @param self The snapshot to check
 * @param predicate Tests the count
 * @returns Whether it is `Closed` and the predicate holds
 */
export function isClosedAnd(
	self: BreakerState,
	predicate: (closed: ClosedCount) => boolean,
): self is Enum<Isolate<BreakerStateVariants, "Closed">> & BreakerState;
export function isClosedAnd(
	self: BreakerState,
	predicate: (closed: ClosedCount) => boolean,
): boolean {
	return isolateAnd(self, "Closed", predicate);
}

/**
 * Checks whether a snapshot is of an open breaker.
 *
 * Narrows the variant, so when it opened can be read directly.
 *
 * @param self The snapshot to check
 * @returns Whether it is `Open`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { HalfOpen, isOpen, Open } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(isOpen(Open(1_000)), true);
 * assertEquals(isOpen(HalfOpen(0)), false);
 * ```
 */
export function isOpen(
	self: BreakerState,
): self is Enum<Isolate<BreakerStateVariants, "Open">> & BreakerState {
	return isolate(self, "Open");
}

/**
 * Checks whether a snapshot is of an open breaker, opened at a time that
 * satisfies a predicate.
 *
 * On a snapshot already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the snapshot as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The snapshot to check
 * @param predicate Tests when it opened
 * @returns Whether it is `Open` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOpenAnd, Open } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(isOpenAnd(Open(1_000), (since) => since < 2_000), true);
 * ```
 */
export function isOpenAnd(
	self: Enum<Isolate<BreakerStateVariants, "Open">> & BreakerState,
	predicate: (since: number) => boolean,
): boolean;
/**
 * Checks whether a snapshot is `Open`, opened at a time that satisfies a
 * predicate, narrowing the variant when it is: the form for a snapshot not
 * yet narrowed to `Open`.
 *
 * @param self The snapshot to check
 * @param predicate Tests when it opened
 * @returns Whether it is `Open` and the predicate holds
 */
export function isOpenAnd(
	self: BreakerState,
	predicate: (since: number) => boolean,
): self is Enum<Isolate<BreakerStateVariants, "Open">> & BreakerState;
export function isOpenAnd(
	self: BreakerState,
	predicate: (since: number) => boolean,
): boolean {
	return isolateAnd(self, "Open", predicate);
}

/**
 * Checks whether a snapshot is of a half-open breaker.
 *
 * Narrows the variant, so its trials in flight can be read directly.
 *
 * @param self The snapshot to check
 * @returns Whether it is `HalfOpen`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { HalfOpen, isHalfOpen, Open } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(isHalfOpen(HalfOpen(1)), true);
 * assertEquals(isHalfOpen(Open(1_000)), false);
 * ```
 */
export function isHalfOpen(
	self: BreakerState,
): self is Enum<Isolate<BreakerStateVariants, "HalfOpen">> & BreakerState {
	return isolate(self, "HalfOpen");
}

/**
 * Checks whether a snapshot is of a half-open breaker, with trials in
 * flight that satisfy a predicate.
 *
 * On a snapshot already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the snapshot as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The snapshot to check
 * @param predicate Tests the trials in flight
 * @returns Whether it is `HalfOpen` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { HalfOpen, isHalfOpenAnd } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(isHalfOpenAnd(HalfOpen(1), (trials) => trials > 0), true);
 * ```
 */
export function isHalfOpenAnd(
	self: Enum<Isolate<BreakerStateVariants, "HalfOpen">> & BreakerState,
	predicate: (trials: number) => boolean,
): boolean;
/**
 * Checks whether a snapshot is `HalfOpen`, with trials in flight that
 * satisfy a predicate, narrowing the variant when it is: the form for a
 * snapshot not yet narrowed to `HalfOpen`.
 *
 * @param self The snapshot to check
 * @param predicate Tests the trials in flight
 * @returns Whether it is `HalfOpen` and the predicate holds
 */
export function isHalfOpenAnd(
	self: BreakerState,
	predicate: (trials: number) => boolean,
): self is Enum<Isolate<BreakerStateVariants, "HalfOpen">> & BreakerState;
export function isHalfOpenAnd(
	self: BreakerState,
	predicate: (trials: number) => boolean,
): boolean {
	return isolateAnd(self, "HalfOpen", predicate);
}

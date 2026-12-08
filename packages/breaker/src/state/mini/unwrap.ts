/**
 * Getting a value out of a BreakerState: for `Closed`, `Open`, `HalfOpen`, `expect…` and
 * `unwrap…` return what it holds and panic otherwise, and `unwrap…Or` and
 * `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type { BreakerState, ClosedCount } from "./core.ts";

/**
 * Returns the count of `Closed`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Closed`
 * @returns The count
 * @throws {Panic} with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Closed, expectClosed, Open } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(expectClosed(Closed({ failures: 2, era: 0 }), "must be Closed"), { failures: 2, era: 0 });
 * assertThrows(() => expectClosed(Open(1_000), "must be Closed"), Panic, "must be Closed");
 * ```
 */
export function expectClosed(self: BreakerState, message: string): ClosedCount {
	assertIsolated(self, "Closed", message);

	return union(self);
}

/**
 * Returns the count of `Closed`, or panics otherwise. Prefer
 * {@linkcode expectClosed}, whose message says why it should be `Closed`.
 *
 * @param self The value to unwrap
 * @returns The count
 * @throws {Panic} with message "BreakerState unwrapClosed failed!", and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Closed, Open, unwrapClosed } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrapClosed(Closed({ failures: 2, era: 0 })), { failures: 2, era: 0 });
 * assertThrows(() => unwrapClosed(Open(1_000)), Panic, "BreakerState unwrapClosed failed!");
 * ```
 */
export function unwrapClosed(self: BreakerState): ClosedCount {
	return expectClosed(self, "BreakerState unwrapClosed failed!");
}

/**
 * Returns the count of `Closed`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The count to return if it is not `Closed`
 * @returns The count, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, Open, unwrapClosedOr } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrapClosedOr(Closed({ failures: 2, era: 0 }), { failures: 0, era: 0 }), { failures: 2, era: 0 });
 * assertEquals(unwrapClosedOr(Open(1_000), { failures: 0, era: 0 }), { failures: 0, era: 0 });
 * ```
 */
export function unwrapClosedOr(
	self: BreakerState,
	fallback: ClosedCount,
): ClosedCount {
	return match(self)({
		Closed: (value) => value,
		Open: () => fallback,
		HalfOpen: () => fallback,
	});
}

/**
 * Returns the count of `Closed`, or computes one from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the count from the value, if it is not `Closed`
 * @returns The count, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, Open, unwrapClosedOrElse } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrapClosedOrElse(Open(1_000), () => ({ failures: 0, era: 0 })), { failures: 0, era: 0 });
 * ```
 */
export function unwrapClosedOrElse(
	self: BreakerState,
	fallback: (other: BreakerState) => ClosedCount,
): ClosedCount {
	return match(self)({
		Closed: (value) => value,
		Open: () => fallback(self),
		HalfOpen: () => fallback(self),
	});
}

/**
 * Returns the time it opened of `Open`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Open`
 * @returns The time it opened
 * @throws {Panic} with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectOpen, HalfOpen, Open } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(expectOpen(Open(1_000), "must be Open"), 1_000);
 * assertThrows(() => expectOpen(HalfOpen(1), "must be Open"), Panic, "must be Open");
 * ```
 */
export function expectOpen(self: BreakerState, message: string): number {
	assertIsolated(self, "Open", message);

	return union(self);
}

/**
 * Returns the time it opened of `Open`, or panics otherwise. Prefer
 * {@linkcode expectOpen}, whose message says why it should be `Open`.
 *
 * @param self The value to unwrap
 * @returns The time it opened
 * @throws {Panic} with message "BreakerState unwrapOpen failed!", and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { HalfOpen, Open, unwrapOpen } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrapOpen(Open(1_000)), 1_000);
 * assertThrows(() => unwrapOpen(HalfOpen(1)), Panic, "BreakerState unwrapOpen failed!");
 * ```
 */
export function unwrapOpen(self: BreakerState): number {
	return expectOpen(self, "BreakerState unwrapOpen failed!");
}

/**
 * Returns the time it opened of `Open`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The time it opened to return if it is not `Open`
 * @returns The time it opened, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { HalfOpen, Open, unwrapOpenOr } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrapOpenOr(Open(1_000), 0), 1_000);
 * assertEquals(unwrapOpenOr(HalfOpen(1), 0), 0);
 * ```
 */
export function unwrapOpenOr(self: BreakerState, fallback: number): number {
	return match(self)({
		Closed: () => fallback,
		Open: (value) => value,
		HalfOpen: () => fallback,
	});
}

/**
 * Returns the time it opened of `Open`, or computes one from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the time it opened from the value, if it is not `Open`
 * @returns The time it opened, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { HalfOpen, Open, unwrapOpenOrElse } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrapOpenOrElse(HalfOpen(1), () => (0)), 0);
 * ```
 */
export function unwrapOpenOrElse(
	self: BreakerState,
	fallback: (other: BreakerState) => number,
): number {
	return match(self)({
		Closed: () => fallback(self),
		Open: (value) => value,
		HalfOpen: () => fallback(self),
	});
}

/**
 * Returns the trials in flight of `HalfOpen`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `HalfOpen`
 * @returns The trials in flight
 * @throws {Panic} with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectHalfOpen, HalfOpen, Open } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(expectHalfOpen(HalfOpen(1), "must be HalfOpen"), 1);
 * assertThrows(() => expectHalfOpen(Open(1_000), "must be HalfOpen"), Panic, "must be HalfOpen");
 * ```
 */
export function expectHalfOpen(self: BreakerState, message: string): number {
	assertIsolated(self, "HalfOpen", message);

	return union(self);
}

/**
 * Returns the trials in flight of `HalfOpen`, or panics otherwise. Prefer
 * {@linkcode expectHalfOpen}, whose message says why it should be `HalfOpen`.
 *
 * @param self The value to unwrap
 * @returns The trials in flight
 * @throws {Panic} with message "BreakerState unwrapHalfOpen failed!", and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { HalfOpen, Open, unwrapHalfOpen } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrapHalfOpen(HalfOpen(1)), 1);
 * assertThrows(() => unwrapHalfOpen(Open(1_000)), Panic, "BreakerState unwrapHalfOpen failed!");
 * ```
 */
export function unwrapHalfOpen(self: BreakerState): number {
	return expectHalfOpen(self, "BreakerState unwrapHalfOpen failed!");
}

/**
 * Returns the trials in flight of `HalfOpen`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The trials in flight to return if it is not `HalfOpen`
 * @returns The trials in flight, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { HalfOpen, Open, unwrapHalfOpenOr } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrapHalfOpenOr(HalfOpen(1), 0), 1);
 * assertEquals(unwrapHalfOpenOr(Open(1_000), 0), 0);
 * ```
 */
export function unwrapHalfOpenOr(self: BreakerState, fallback: number): number {
	return match(self)({
		Closed: () => fallback,
		Open: () => fallback,
		HalfOpen: (value) => value,
	});
}

/**
 * Returns the trials in flight of `HalfOpen`, or computes one from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the trials in flight from the value, if it is not `HalfOpen`
 * @returns The trials in flight, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { HalfOpen, Open, unwrapHalfOpenOrElse } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrapHalfOpenOrElse(Open(1_000), () => (0)), 0);
 * ```
 */
export function unwrapHalfOpenOrElse(
	self: BreakerState,
	fallback: (other: BreakerState) => number,
): number {
	return match(self)({
		Closed: () => fallback(self),
		Open: () => fallback(self),
		HalfOpen: (value) => value,
	});
}

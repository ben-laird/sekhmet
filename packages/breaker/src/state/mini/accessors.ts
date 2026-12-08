/**
 * Reading a BreakerState as an `Option`: `closed`, `open`, `halfOpen`, each named after its variant.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { BreakerState, ClosedCount } from "./core.ts";

/**
 * The count of a closed breaker: `Some` of its count for `Closed`, else `None`.
 *
 * @param self The value to read
 * @returns `Some(count)` for `Closed`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Closed, closed, Open } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrap(closed(Closed({ failures: 2, era: 0 }))), { failures: 2, era: 0 });
 * assertEquals(isNone(closed(Open(1_000))), true);
 * ```
 */
export function closed(self: BreakerState): Option<ClosedCount> {
	return match(self)({
		Closed: (value) => Some(value),
		Open: () => None<ClosedCount>(),
		HalfOpen: () => None<ClosedCount>(),
	});
}

/**
 * When an open breaker opened: `Some` of its time it opened for `Open`, else `None`.
 *
 * @param self The value to read
 * @returns `Some(since)` for `Open`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { HalfOpen, Open, open } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrap(open(Open(1_000))), 1_000);
 * assertEquals(isNone(open(HalfOpen(1))), true);
 * ```
 */
export function open(self: BreakerState): Option<number> {
	return match(self)({
		Closed: () => None<number>(),
		Open: (value) => Some(value),
		HalfOpen: () => None<number>(),
	});
}

/**
 * The trials a half-open breaker has in flight: `Some` of its trials in flight for `HalfOpen`, else `None`.
 *
 * @param self The value to read
 * @returns `Some(trials)` for `HalfOpen`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { HalfOpen, halfOpen, Open } from "@sekhmet/breaker/state/mini";
 *
 * assertEquals(unwrap(halfOpen(HalfOpen(1))), 1);
 * assertEquals(isNone(halfOpen(Open(1_000))), true);
 * ```
 */
export function halfOpen(self: BreakerState): Option<number> {
	return match(self)({
		Closed: () => None<number>(),
		Open: () => None<number>(),
		HalfOpen: (value) => Some(value),
	});
}

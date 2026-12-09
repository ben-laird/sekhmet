/**
 * Taking what a presence holds, or panicking: `expectJoined`,
 * `unwrapJoined`, `expectLeft` and `unwrapLeft`.
 *
 * @module
 */

import { assertIsolated, union } from "@sekhmet/enum/core/mini";
import type { Headcount, Presence } from "./core.ts";

/**
 * Takes the headcount an observer attaching left, or panics with `message`.
 *
 * @param self The presence
 * @param message The panic's message when it is not `Joined`
 * @returns The headcount
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Left`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectJoined, Joined } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(expectJoined(Joined({ count: 1 }), "a join"), { count: 1 });
 * ```
 */
export function expectJoined(self: Presence, message: string): Headcount {
	assertIsolated(self, "Joined", message);
	return union(self);
}

/**
 * Takes the headcount an observer attaching left, or panics.
 *
 * @param self The presence
 * @returns The headcount
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Left`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Joined, unwrapJoined } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(unwrapJoined(Joined({ count: 3 })).count, 3);
 * ```
 */
export function unwrapJoined(self: Presence): Headcount {
	return expectJoined(self, "Presence unwrapJoined failed!");
}

/**
 * Takes the headcount an observer detaching left, or panics with `message`.
 *
 * @param self The presence
 * @param message The panic's message when it is not `Left`
 * @returns The headcount
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Joined`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectLeft, Left } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(expectLeft(Left({ count: 0 }), "a leave"), { count: 0 });
 * ```
 */
export function expectLeft(self: Presence, message: string): Headcount {
	assertIsolated(self, "Left", message);
	return union(self);
}

/**
 * Takes the headcount an observer detaching left, or panics.
 *
 * @param self The presence
 * @returns The headcount
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Joined`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Left, unwrapLeft } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(unwrapLeft(Left({ count: 0 })).count, 0);
 * ```
 */
export function unwrapLeft(self: Presence): Headcount {
	return expectLeft(self, "Presence unwrapLeft failed!");
}

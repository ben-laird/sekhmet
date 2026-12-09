/**
 * Testing a presence: `isJoined`, `isJoinedAnd`, `isLeft` and `isLeftAnd`.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Headcount, Presence, PresenceVariants } from "./core.ts";

/**
 * Checks whether an observer attached.
 *
 * @param self The presence to check
 * @returns Whether it is `Joined`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isJoined, Joined, Left } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(isJoined(Joined({ count: 1 })), true);
 * assertEquals(isJoined(Left({ count: 0 })), false);
 * ```
 */
export function isJoined(
	self: Presence,
): self is Enum<Isolate<PresenceVariants, "Joined">> & Presence {
	return isolate(self, "Joined");
}

/**
 * Checks whether an observer attached, and the headcount it left satisfies
 * a predicate.
 *
 * @param self The presence to check
 * @param predicate Tests the headcount
 * @returns Whether it is `Joined` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isJoinedAnd, Joined } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(isJoinedAnd(Joined({ count: 1 }), ({ count }) => count === 1), true);
 * assertEquals(isJoinedAnd(Joined({ count: 2 }), ({ count }) => count === 1), false);
 * ```
 */
export function isJoinedAnd(
	self: Presence,
	predicate: (headcount: Headcount) => boolean,
): self is Enum<Isolate<PresenceVariants, "Joined">> & Presence {
	return isolateAnd(self, "Joined", predicate);
}

/**
 * Checks whether an observer detached.
 *
 * @param self The presence to check
 * @returns Whether it is `Left`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isLeft, Joined, Left } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(isLeft(Left({ count: 0 })), true);
 * assertEquals(isLeft(Joined({ count: 1 })), false);
 * ```
 */
export function isLeft(
	self: Presence,
): self is Enum<Isolate<PresenceVariants, "Left">> & Presence {
	return isolate(self, "Left");
}

/**
 * Checks whether an observer detached, and the headcount it left satisfies
 * a predicate: `isLeftAnd(presence, ({ count }) => count === 0)` is "no one
 * is listening any more".
 *
 * @param self The presence to check
 * @param predicate Tests the headcount
 * @returns Whether it is `Left` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isLeftAnd, Left } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(isLeftAnd(Left({ count: 0 }), ({ count }) => count === 0), true);
 * assertEquals(isLeftAnd(Left({ count: 1 }), ({ count }) => count === 0), false);
 * ```
 */
export function isLeftAnd(
	self: Presence,
	predicate: (headcount: Headcount) => boolean,
): self is Enum<Isolate<PresenceVariants, "Left">> & Presence {
	return isolateAnd(self, "Left", predicate);
}

/**
 * Reading what a presence holds: `joined` and `left` as `Option`s, and
 * `count`, which reads either.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Headcount, Presence } from "./core.ts";

/**
 * Reads the headcount an observer attaching left.
 *
 * @param self The presence to read
 * @returns `Some(headcount)` for `Joined`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Joined, joined, Left } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(unwrap(joined(Joined({ count: 2 }))), { count: 2 });
 * assertEquals(isNone(joined(Left({ count: 1 }))), true);
 * ```
 */
export function joined(self: Presence): Option<Headcount> {
	return match(self)({
		Joined: (headcount) => Some(headcount),
		Left: () => None<Headcount>(),
	});
}

/**
 * Reads the headcount an observer detaching left.
 *
 * @param self The presence to read
 * @returns `Some(headcount)` for `Left`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Joined, Left, left } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(unwrap(left(Left({ count: 0 }))), { count: 0 });
 * assertEquals(isNone(left(Joined({ count: 1 }))), true);
 * ```
 */
export function left(self: Presence): Option<Headcount> {
	return match(self)({
		Joined: () => None<Headcount>(),
		Left: (headcount) => Some(headcount),
	});
}

/**
 * Reads how many observers are attached once the event happened, whichever
 * variant it is.
 *
 * @param self The presence to read
 * @returns The count it leaves
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { count, Joined, Left } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(count(Joined({ count: 2 })), 2);
 * assertEquals(count(Left({ count: 0 })), 0);
 * ```
 */
export function count(self: Presence): number {
	return match(self)({
		Joined: (headcount) => headcount.count,
		Left: (headcount) => headcount.count,
	});
}

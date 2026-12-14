/**
 * The `Presence` class, its `Joined` and `Left` constructors, and the
 * `Headcount` both carry.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * What a presence event carries: how many observers are attached to the
 * node once the event happened.
 *
 * @example
 * ```ts
 * import type { Headcount } from "@sekhmet/nun/presence/mini";
 *
 * const headcount: Headcount = { count: 2 };
 * ```
 */
export interface Headcount {
	/** The observers attached to the node: subscriptions and operators reading it. */
	readonly count: number;
}

/**
 * The variant types for a Presence:
 * - `Joined`: an observer attached, leaving the headcount it holds;
 * - `Left`: an observer detached, leaving the headcount it holds.
 */
type Variants = Split<{
	Joined: [headcount: Headcount];
	Left: [headcount: Headcount];
}>;

export type { Variants as PresenceVariants };

/**
 * Who is listening to a node: what its presence stream delivers. Each event
 * is one observer attaching (`Joined({ count })`) or detaching
 * (`Left({ count })`), with the count it leaves. "No one is listening any
 * more" is `Left({ count: 0 })`.
 *
 * A presence subscriber first hears the current count, as the event that
 * would have left it there: `Left({ count: 0 })` when nobody is attached,
 * otherwise `Joined({ count })`.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Joined, Left, type Presence } from "@sekhmet/nun/presence/mini";
 *
 * const describe = (presence: Presence): string => {
 * 	return match(presence)({
 * 		Joined: ({ count }) => `joined, ${count} listening`,
 * 		Left: ({ count }) => `left, ${count} listening`,
 * 	});
 * };
 *
 * assertEquals(describe(Joined({ count: 1 })), "joined, 1 listening");
 * assertEquals(describe(Left({ count: 0 })), "left, 0 listening");
 * ```
 */
export class Presence extends Enum<Variants> {}

/**
 * Constructs the event of an observer attaching (the `Joined` variant).
 *
 * @param headcount The count it leaves
 * @returns A `Joined` presence
 *
 * @example
 * ```ts
 * import { Joined, type Presence } from "@sekhmet/nun/presence/mini";
 *
 * const presence: Presence = Joined({ count: 1 });
 * ```
 */
export function Joined(headcount: Headcount): Presence {
	return new Presence("Joined", headcount);
}

/**
 * Constructs the event of an observer detaching (the `Left` variant).
 *
 * @param headcount The count it leaves
 * @returns A `Left` presence
 *
 * @example
 * ```ts
 * import { Left, type Presence } from "@sekhmet/nun/presence/mini";
 *
 * const presence: Presence = Left({ count: 0 });
 * ```
 */
export function Left(headcount: Headcount): Presence {
	return new Presence("Left", headcount);
}

/**
 * Matching a status exhaustively: `match`.
 *
 * @module
 */

import { type MatchArms, match as matchEnum } from "@sekhmet/enum/core/mini";
import type { SubscriptionStatus, SubscriptionStatusVariants } from "./core.ts";

/**
 * Matches a status exhaustively, one arm per variant: `@sekhmet/enum`'s
 * `match`, typed for `SubscriptionStatus`. The main `SubscriptionStatus`'s
 * `.match(arms)` is its method form.
 *
 * @template R The type of the end
 * @param self The status to match
 * @returns Takes the arms and returns what the status's arm returns
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, match } from "@sekhmet/nun/status/mini";
 *
 * const described = match(Active())({
 * 	Active: () => "active",
 * 	Ended: () => "ended",
 * 	Unsubscribed: () => "unsubscribed",
 * });
 * assertEquals(described, "active");
 * ```
 */
export function match<R>(
	self: SubscriptionStatus<R>,
): <U>(arms: MatchArms<SubscriptionStatusVariants<R>, U>) => U {
	return matchEnum(self);
}

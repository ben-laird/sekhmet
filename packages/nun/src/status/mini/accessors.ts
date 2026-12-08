/**
 * Reading what a status holds as an `Option`: `ended`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import type { SubscriptionStatus } from "./core.ts";

/**
 * Reads how the stream ended for the subscription.
 *
 * @template R The type of the end
 * @param self The status to read
 * @returns `Some(outcome)` for `Ended`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Active, Ended, ended } from "@sekhmet/nun/status/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(isSome(ended(Ended(Ok(Done())))), true);
 * assertEquals(isNone(ended(Active())), true);
 * ```
 */
export function ended<R>(self: SubscriptionStatus<R>): Option<Outcome<R>> {
	return match(self)({
		Active: () => None<Outcome<R>>(),
		Ended: (outcome) => Some(outcome),
		Unsubscribed: () => None<Outcome<R>>(),
	});
}

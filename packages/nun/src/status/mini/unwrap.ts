/**
 * Taking the end a status holds, or panicking: `expectEnded` and
 * `unwrapEnded`.
 *
 * @module
 */

import { assertIsolated, union } from "@sekhmet/enum/core/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import type { SubscriptionStatus } from "./core.ts";

/**
 * Takes the end's outcome, or panics with `message`.
 *
 * @template R The type of the end
 * @param self The status
 * @param message The panic's message when it is not `Ended`
 * @returns The outcome
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Ended`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, expectEnded } from "@sekhmet/nun/status/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(expectEnded(Ended(Ok(Done())), "an end"), Ok(Done()));
 * ```
 */
export function expectEnded<R>(
	self: SubscriptionStatus<R>,
	message: string,
): Outcome<R> {
	assertIsolated(self, "Ended", message);

	return union(self);
}

/**
 * Takes the end's outcome, or panics.
 *
 * @template R The type of the end
 * @param self The status
 * @returns The outcome
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Ended`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ended, unwrapEnded } from "@sekhmet/nun/status/mini";
 * import { Panicked } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(unwrapEnded(Ended(Panicked("bug"))), Panicked("bug"));
 * ```
 */
export function unwrapEnded<R>(self: SubscriptionStatus<R>): Outcome<R> {
	return expectEnded(self, "SubscriptionStatus unwrapEnded failed!");
}

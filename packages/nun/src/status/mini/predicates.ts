/**
 * Testing a subscription's status: `isActive`, `isEnded`, `isEndedAnd` and
 * `isUnsubscribed`.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Terminal } from "@/src/signal/mini/core.ts";
import type { SubscriptionStatus, SubscriptionStatusVariants } from "./core.ts";

/**
 * Checks whether the subscription still hears its receiver.
 *
 * @param self The status to check
 * @returns Whether it is `Active`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, isActive, Unsubscribed } from "@sekhmet/nun/status/mini";
 *
 * assertEquals(isActive(Active()), true);
 * assertEquals(isActive(Unsubscribed()), false);
 * ```
 */
export function isActive(
	self: SubscriptionStatus,
): self is Enum<Isolate<SubscriptionStatusVariants, "Active">> &
	SubscriptionStatus {
	return isolate(self, "Active");
}

/**
 * Checks whether a terminal reached the subscription.
 *
 * Narrows the variant, so the terminal can be read directly.
 *
 * @param self The status to check
 * @returns Whether it is `Ended`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/signal/mini";
 * import { Active, Ended, isEnded } from "@sekhmet/nun/status/mini";
 *
 * assertEquals(isEnded(Ended(Done())), true);
 * assertEquals(isEnded(Active()), false);
 * ```
 */
export function isEnded(
	self: SubscriptionStatus,
): self is Enum<Isolate<SubscriptionStatusVariants, "Ended">> &
	SubscriptionStatus {
	return isolate(self, "Ended");
}

/**
 * Checks whether a terminal that satisfies a predicate reached the
 * subscription.
 *
 * @param self The status to check
 * @param predicate Tests the terminal
 * @returns Whether it is `Ended` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, Done, isClosed } from "@sekhmet/nun/signal/mini";
 * import { Ended, isEndedAnd } from "@sekhmet/nun/status/mini";
 *
 * assertEquals(isEndedAnd(Ended(Closed({ by: "sender" })), (t) => isClosed(t)), true);
 * assertEquals(isEndedAnd(Ended(Done()), (t) => isClosed(t)), false);
 * ```
 */
export function isEndedAnd(
	self: SubscriptionStatus,
	predicate: (terminal: Terminal) => boolean,
): self is Enum<Isolate<SubscriptionStatusVariants, "Ended">> &
	SubscriptionStatus {
	return isolateAnd(self, "Ended", predicate);
}

/**
 * Checks whether the subscriber closed the subscription first.
 *
 * @param self The status to check
 * @returns Whether it is `Unsubscribed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, isUnsubscribed, Unsubscribed } from "@sekhmet/nun/status/mini";
 *
 * assertEquals(isUnsubscribed(Unsubscribed()), true);
 * assertEquals(isUnsubscribed(Active()), false);
 * ```
 */
export function isUnsubscribed(
	self: SubscriptionStatus,
): self is Enum<Isolate<SubscriptionStatusVariants, "Unsubscribed">> &
	SubscriptionStatus {
	return isolate(self, "Unsubscribed");
}

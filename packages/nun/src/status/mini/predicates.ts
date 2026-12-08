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
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import type { SubscriptionStatus, SubscriptionStatusVariants } from "./core.ts";

/**
 * Checks whether the subscription still hears its receiver.
 *
 * @template R The type of the end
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
export function isActive<R>(
	self: SubscriptionStatus<R>,
): self is Enum<Isolate<SubscriptionStatusVariants<R>, "Active">> &
	SubscriptionStatus<R> {
	return isolate(self, "Active");
}

/**
 * Checks whether the stream's end reached the subscription.
 *
 * Narrows the variant, so the end's outcome can be read directly.
 *
 * @template R The type of the end
 * @param self The status to check
 * @returns Whether it is `Ended`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Active, Ended, isEnded } from "@sekhmet/nun/status/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(isEnded(Ended(Ok(Done()))), true);
 * assertEquals(isEnded(Active()), false);
 * ```
 */
export function isEnded<R>(
	self: SubscriptionStatus<R>,
): self is Enum<Isolate<SubscriptionStatusVariants<R>, "Ended">> &
	SubscriptionStatus<R> {
	return isolate(self, "Ended");
}

/**
 * Checks whether the stream's end reached the subscription with an
 * outcome that satisfies a predicate.
 *
 * @template R The type of the end
 * @param self The status to check
 * @param predicate Tests the outcome
 * @returns Whether it is `Ended` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, isEndedAnd } from "@sekhmet/nun/status/mini";
 * import { isPanicked, Ok, Panicked } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(isEndedAnd(Ended(Panicked("bug")), isPanicked), true);
 * assertEquals(isEndedAnd(Ended(Ok(Done())), isPanicked), false);
 * ```
 */
export function isEndedAnd<R>(
	self: SubscriptionStatus<R>,
	predicate: (outcome: Outcome<R>) => boolean,
): self is Enum<Isolate<SubscriptionStatusVariants<R>, "Ended">> &
	SubscriptionStatus<R> {
	return isolateAnd(self, "Ended", predicate);
}

/**
 * Checks whether the subscriber closed the subscription first.
 *
 * @template R The type of the end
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
export function isUnsubscribed<R>(
	self: SubscriptionStatus<R>,
): self is Enum<Isolate<SubscriptionStatusVariants<R>, "Unsubscribed">> &
	SubscriptionStatus<R> {
	return isolate(self, "Unsubscribed");
}

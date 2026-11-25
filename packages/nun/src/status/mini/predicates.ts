/**
 * Testing a subscription's status: `isActive`, `isEnded`, `isEndedAnd`,
 * `isUnsubscribed` and `isPanicked`.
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
 * @template E The type of the error a failure holds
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
export function isActive<E>(
	self: SubscriptionStatus<E>,
): self is Enum<Isolate<SubscriptionStatusVariants<E>, "Active">> &
	SubscriptionStatus<E> {
	return isolate(self, "Active");
}

/**
 * Checks whether a terminal reached the subscription.
 *
 * Narrows the variant, so the terminal can be read directly.
 *
 * @template E The type of the error a failure holds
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
export function isEnded<E>(
	self: SubscriptionStatus<E>,
): self is Enum<Isolate<SubscriptionStatusVariants<E>, "Ended">> &
	SubscriptionStatus<E> {
	return isolate(self, "Ended");
}

/**
 * Checks whether a terminal that satisfies a predicate reached the
 * subscription.
 *
 * @template E The type of the error a failure holds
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
export function isEndedAnd<E>(
	self: SubscriptionStatus<E>,
	predicate: (terminal: Terminal<E>) => boolean,
): self is Enum<Isolate<SubscriptionStatusVariants<E>, "Ended">> &
	SubscriptionStatus<E> {
	return isolateAnd(self, "Ended", predicate);
}

/**
 * Checks whether the subscriber closed the subscription first.
 *
 * @template E The type of the error a failure holds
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
export function isUnsubscribed<E>(
	self: SubscriptionStatus<E>,
): self is Enum<Isolate<SubscriptionStatusVariants<E>, "Unsubscribed">> &
	SubscriptionStatus<E> {
	return isolate(self, "Unsubscribed");
}

/**
 * Checks whether the subscription's observer threw, which unsubscribed it.
 *
 * Narrows the variant, so what was thrown can be read directly.
 *
 * @template E The type of the error a failure holds
 * @param self The status to check
 * @returns Whether it is `Panicked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, isPanicked, Panicked } from "@sekhmet/nun/status/mini";
 *
 * assertEquals(isPanicked(Panicked("bug")), true);
 * assertEquals(isPanicked(Active()), false);
 * ```
 */
export function isPanicked<E>(
	self: SubscriptionStatus<E>,
): self is Enum<Isolate<SubscriptionStatusVariants<E>, "Panicked">> &
	SubscriptionStatus<E> {
	return isolate(self, "Panicked");
}

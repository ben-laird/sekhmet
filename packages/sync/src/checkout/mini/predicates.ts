/**
 * Testing a checkout: `isCheckedOut`, `isCancelled`, `isRefused` and
 * `isPanicked`.
 *
 * @module
 */

import { type Enum, type Isolate, isolate } from "@sekhmet/enum/core/mini";
import type { Checkout, CheckoutVariants } from "./core.ts";

/**
 * Checks whether a checkout got a resource.
 *
 * Narrows the variant, so the guard can be read directly, and the reason
 * to `never`.
 *
 * @template T The type of the pooled resource
 * @template C The cause the guard ends with
 * @template R The reason a cancelled checkout carries
 * @param self The checkout to check
 * @returns Whether it is `CheckedOut`
 *
 * @example
 * ```ts
 * import { isCheckedOut, Refused } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isCheckedOut(Refused("shutdown")), false);
 * ```
 */
export function isCheckedOut<T, C, R>(
	self: Checkout<T, C, R>,
): self is Enum<Isolate<CheckoutVariants<T, C, R>, "CheckedOut">> &
	Checkout<T, C, never> {
	return isolate(self, "CheckedOut");
}

/**
 * Checks whether a checkout was cancelled before it got a resource.
 *
 * Narrows the variant, so the reason can be read directly, and the
 * resource type to `never`.
 *
 * @template T The type of the pooled resource
 * @template C The cause a guard would end with
 * @template R The reason it carries
 * @param self The checkout to check
 * @returns Whether it is `Cancelled`
 *
 * @example
 * ```ts
 * import { Cancelled, isCancelled } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isCancelled(Cancelled("timed out")), true);
 * ```
 */
export function isCancelled<T, C, R>(
	self: Checkout<T, C, R>,
): self is Enum<Isolate<CheckoutVariants<T, C, R>, "Cancelled">> &
	Checkout<never, C, R> {
	return isolate(self, "Cancelled");
}

/**
 * Checks whether the pool refused a checkout, since it had started ending.
 *
 * Narrows the variant, so the pool's cause can be read directly, and the
 * resource and reason types to `never`.
 *
 * @template T The type of the pooled resource
 * @template C The cause the pool ended with
 * @template R The reason a cancelled checkout would carry
 * @param self The checkout to check
 * @returns Whether it is `Refused`
 *
 * @example
 * ```ts
 * import { isRefused, Refused } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isRefused(Refused("shutdown")), true);
 * ```
 */
export function isRefused<T, C, R>(
	self: Checkout<T, C, R>,
): self is Enum<Isolate<CheckoutVariants<T, C, R>, "Refused">> &
	Checkout<never, C, never> {
	return isolate(self, "Refused");
}

/**
 * Checks whether starting a checkout's new resource panicked.
 *
 * Narrows the variant, so the payload can be read directly, and the
 * resource and reason types to `never`.
 *
 * @template T The type of the pooled resource
 * @template C The cause a guard would end with
 * @template R The reason a cancelled checkout would carry
 * @param self The checkout to check
 * @returns Whether it is `Panicked`
 *
 * @example
 * ```ts
 * import { isPanicked, Panicked } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isPanicked(Panicked("boom")), true);
 * ```
 */
export function isPanicked<T, C, R>(
	self: Checkout<T, C, R>,
): self is Enum<Isolate<CheckoutVariants<T, C, R>, "Panicked">> &
	Checkout<never, C, never> {
	return isolate(self, "Panicked");
}

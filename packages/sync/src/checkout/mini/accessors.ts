/**
 * Reading a checkout's value as an `Option`: `checkedOut`, `cancelled`,
 * `refused` and `panicked`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Lifetime } from "@sekhmet/lifetime";
import type { Checkout } from "./core.ts";

/**
 * The guard, if the checkout got a resource.
 *
 * @template T The type of the pooled resource
 * @template C The cause the guard ends with
 * @template R The reason a cancelled checkout carries
 * @param self The checkout
 * @returns `Some(guard)` for `CheckedOut`, else `None`
 *
 * @example
 * ```ts
 * import { isNone } from "@sekhmet/enum/option/mini";
 * import { checkedOut, Refused } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isNone(checkedOut(Refused("shutdown"))), true);
 * ```
 */
export function checkedOut<T, C, R>(
	self: Checkout<T, C, R>,
): Option<Lifetime<T, C>> {
	return match(self)({
		CheckedOut: (guard) => Some(guard),
		Cancelled: () => None<Lifetime<T, C>>(),
		Refused: () => None<Lifetime<T, C>>(),
		Panicked: () => None<Lifetime<T, C>>(),
	});
}

/**
 * The reason, if the checkout was cancelled.
 *
 * @template T The type of the pooled resource
 * @template C The cause a guard would end with
 * @template R The reason it carries
 * @param self The checkout
 * @returns `Some(reason)` for `Cancelled`, else `None`
 *
 * @example
 * ```ts
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { Cancelled, cancelled } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(unwrap(cancelled(Cancelled("timed out"))), "timed out");
 * ```
 */
export function cancelled<T, C, R>(self: Checkout<T, C, R>): Option<R> {
	return match(self)({
		CheckedOut: () => None<R>(),
		Cancelled: (reason) => Some(reason),
		Refused: () => None<R>(),
		Panicked: () => None<R>(),
	});
}

/**
 * The pool's cause, if it refused the checkout.
 *
 * @template T The type of the pooled resource
 * @template C The cause the pool ended with
 * @template R The reason a cancelled checkout would carry
 * @param self The checkout
 * @returns `Some(cause)` for `Refused`, else `None`
 *
 * @example
 * ```ts
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { Refused, refused } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(unwrap(refused(Refused("shutdown"))), "shutdown");
 * ```
 */
export function refused<T, C, R>(self: Checkout<T, C, R>): Option<C> {
	return match(self)({
		CheckedOut: () => None<C>(),
		Cancelled: () => None<C>(),
		Refused: (cause) => Some(cause),
		Panicked: () => None<C>(),
	});
}

/**
 * The payload, if starting the resource panicked.
 *
 * @template T The type of the pooled resource
 * @template C The cause a guard would end with
 * @template R The reason a cancelled checkout would carry
 * @param self The checkout
 * @returns `Some(payload)` for `Panicked`, else `None`
 *
 * @example
 * ```ts
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { Panicked, panicked } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(unwrap(panicked(Panicked("boom"))), "boom");
 * ```
 */
export function panicked<T, C, R>(self: Checkout<T, C, R>): Option<unknown> {
	return match(self)({
		CheckedOut: () => None<unknown>(),
		Cancelled: () => None<unknown>(),
		Refused: () => None<unknown>(),
		Panicked: (payload) => Some(payload),
	});
}

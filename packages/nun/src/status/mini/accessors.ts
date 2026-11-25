/**
 * Reading a subscription's status: `ended` and `panicked` as `Option`s, and
 * the panicking `expectEnded` and `unwrapEnded`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { panic } from "@sekhmet/panic/mini/core";
import type { Terminal } from "@/src/signal/mini/core.ts";
import type { SubscriptionStatus } from "./core.ts";

/**
 * Reads the terminal that reached the subscription.
 *
 * @template E The type of the error a failure holds
 * @param self The status to read
 * @returns `Some(terminal)` for `Ended`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 * import { Done } from "@sekhmet/nun/signal/mini";
 * import { Active, Ended, ended } from "@sekhmet/nun/status/mini";
 *
 * assertEquals(isSome(ended(Ended(Done()))), true);
 * assertEquals(isNone(ended(Active())), true);
 * ```
 */
export function ended<E>(self: SubscriptionStatus<E>): Option<Terminal<E>> {
	return match(self)({
		Active: () => None<Terminal<E>>(),
		Ended: (terminal) => Some(terminal),
		Unsubscribed: () => None<Terminal<E>>(),
		Panicked: () => None<Terminal<E>>(),
	});
}

/**
 * Takes the terminal that reached the subscription, or panics with
 * `message`.
 *
 * @template E The type of the error a failure holds
 * @param self The status
 * @param message The panic's message when it is not `Ended`
 * @returns The terminal
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { Done } from "@sekhmet/nun/signal/mini";
 * import { Ended, expectEnded } from "@sekhmet/nun/status/mini";
 *
 * assertEquals(unionKinds(expectEnded(Ended(Done()), "ended")), "Done");
 * ```
 */
export function expectEnded<E>(
	self: SubscriptionStatus<E>,
	message: string,
): Terminal<E> {
	return match(self)({
		Active: () => panic({ message, cause: self }),
		Ended: (terminal) => terminal,
		Unsubscribed: () => panic({ message, cause: self }),
		Panicked: () => panic({ message, cause: self }),
	});
}

/**
 * Takes the terminal that reached the subscription, or panics.
 *
 * @template E The type of the error a failure holds
 * @param self The status
 * @returns The terminal
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { Failed } from "@sekhmet/nun/signal/mini";
 * import { Ended, unwrapEnded } from "@sekhmet/nun/status/mini";
 *
 * assertEquals(unionKinds(unwrapEnded(Ended(Failed("x")))), "Failed");
 * ```
 */
export function unwrapEnded<E>(self: SubscriptionStatus<E>): Terminal<E> {
	return expectEnded(self, "SubscriptionStatus unwrapEnded failed!");
}

/**
 * Reads what the subscription's observer threw.
 *
 * @template E The type of the error a failure holds
 * @param self The status to read
 * @returns `Some(payload)` for `Panicked`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Active, Panicked, panicked } from "@sekhmet/nun/status/mini";
 *
 * assertEquals(unwrap(panicked(Panicked("bug"))), "bug");
 * assertEquals(isNone(panicked(Active())), true);
 * ```
 */
export function panicked<E>(self: SubscriptionStatus<E>): Option<unknown> {
	return match(self)({
		Active: () => None<unknown>(),
		Ended: () => None<unknown>(),
		Unsubscribed: () => None<unknown>(),
		Panicked: (payload) => Some(payload),
	});
}

/**
 * Reading a subscription's status: `ended` as an `Option`, and the
 * panicking `expectEnded` and `unwrapEnded`.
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
export function ended(self: SubscriptionStatus): Option<Terminal> {
	return match(self)({
		Active: () => None<Terminal>(),
		Ended: (terminal) => Some(terminal),
		Unsubscribed: () => None<Terminal>(),
	});
}

/**
 * Takes the terminal that reached the subscription, or panics with
 * `message`.
 *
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
export function expectEnded(
	self: SubscriptionStatus,
	message: string,
): Terminal {
	return match(self)({
		Active: () => panic({ message, cause: self }),
		Ended: (terminal) => terminal,
		Unsubscribed: () => panic({ message, cause: self }),
	});
}

/**
 * Takes the terminal that reached the subscription, or panics.
 *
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
export function unwrapEnded(self: SubscriptionStatus): Terminal {
	return expectEnded(self, "SubscriptionStatus unwrapEnded failed!");
}

/**
 * The `Subscription` for method chaining: one subscriber's lightweight
 * handle on a receiver, its own lifetime, with a main status it can query
 * at any time.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import type { Subscription } from "@sekhmet/nun/subscription";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const subscription: Subscription = receiver.subscribe(() => {});
 * subscription.close();
 * assertEquals(subscription.status().isUnsubscribed(), true);
 * ```
 *
 * @module
 */

import type { Ending } from "@/src/ending/main/mod.ts";
import { SubscriptionStatus } from "@/src/status/main/mod.ts";
import * as mini from "../mini/mod.ts";

/**
 * One subscriber's handle on a receiver, as mini's
 * {@linkcode mini.Subscription}, whose status is a main
 * `SubscriptionStatus`, holding a main `Outcome` of the stream's end.
 *
 * Get one from a main receiver's `subscribe`; its constructor is internal.
 * It is covariant in `R`.
 *
 * @template R The type of the end
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * {
 * 	using subscription = receiver.subscribe((signal) => {
 * 		signal.inspect((value) => void heard.push(value));
 * 	});
 * 	sender.send(1);
 * 	assertEquals(subscription.status().isActive(), true);
 * }
 * sender.send(2);
 * assertEquals(heard, [1]);
 * ```
 */
export class Subscription<out R = Ending> extends mini.Subscription<R> {
	/**
	 * Reads where the subscription is: `Active()` while it hears its
	 * receiver, then `Ended(outcome)` or `Unsubscribed()` for good. It
	 * changes before the observer hears the `Ended` signal, never after. A
	 * main status, holding a main `Outcome` of the stream's end.
	 *
	 * @returns The status
	 */
	override status(): SubscriptionStatus<R> {
		return SubscriptionStatus.fromMini(super.status());
	}
}

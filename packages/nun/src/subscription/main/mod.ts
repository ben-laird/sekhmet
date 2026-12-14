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

import type { DispatchSignal } from "@sekhmet/dispatch";
import {
	assertEliminated,
	type Eliminate,
	type Enum,
} from "@sekhmet/enum/core/mini";
import type { Lifetime } from "@sekhmet/lifetime";
import type { Ending } from "@/src/ending/main/mod.ts";
import { frozen } from "@/src/kernel/seal.ts";
import {
	SubscriptionStatus,
	type SubscriptionStatusVariants,
} from "@/src/status/main/mod.ts";
import type * as statuses from "@/src/status/mini/core.ts";
import * as mini from "../mini/mod.ts";

/**
 * How a subscription finished, as mini's {@linkcode mini.FinalStatus}: a
 * main {@linkcode SubscriptionStatus} narrowed past `Active`, so
 * `Ended(outcome)` or `Unsubscribed()`, holding a main `Outcome` of the
 * stream's end. It is what a main {@linkcode Subscription.ended} dispatches,
 * so the status's methods work on it, and enum's `match` takes it with the
 * `Ended` and `Unsubscribed` arms alone. It is covariant in `R`.
 *
 * @template R The type of the end
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import type { FinalStatus } from "@sekhmet/nun/subscription";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const subscription = receiver.subscribe(() => {});
 * const finals: FinalStatus[] = [];
 * subscription.ended.whenDispatched((end) => void finals.push(end));
 * sender.done();
 *
 * assertEquals(finals.map((end) => end.isEnded()), [true]);
 * ```
 */
export type FinalStatus<R = Ending> = Enum<
	Eliminate<SubscriptionStatusVariants<R>, "Active">
> &
	SubscriptionStatus<R>;

/**
 * One subscriber's handle on a receiver, as mini's
 * {@linkcode mini.Subscription}, whose status, and the
 * {@linkcode FinalStatus} its `ended` dispatches, are main
 * `SubscriptionStatus`es, holding a main `Outcome` of the stream's end.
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
	 * Dispatches once, with how the subscription finished, as mini's
	 * {@linkcode mini.Subscription.ended}: a main {@linkcode FinalStatus},
	 * `Ended(outcome)` or `Unsubscribed()`, never `Active()`. A listener
	 * added later hears it at once. It dispatches as the lifetime starts ending, so before its
	 * cleanups, before the observer hears an `Ended` signal, and before the
	 * receiver's presence hears this subscription leave.
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { channel } from "@sekhmet/nun";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
	 * const subscription = receiver.subscribe(() => {});
	 * subscription.close();
	 *
	 * let unsubscribed = false;
	 * subscription.ended.whenDispatched((end) => {
	 * 	unsubscribed = end.isUnsubscribed();
	 * });
	 * assertEquals(unsubscribed, true);
	 * ```
	 */
	override readonly ended: DispatchSignal<FinalStatus<R>>;

	/**
	 * Internal: wraps a subscription's lifetime, the status it reads, and
	 * the signal of its final status, each read as main. A main receiver's
	 * `subscribe` builds it; nothing else should.
	 *
	 * @param options The subscription's lifetime, what reads its mini
	 *   status, and what dispatches its mini final status
	 */
	constructor(options: {
		readonly lifetime: Lifetime;
		readonly status: () => statuses.SubscriptionStatus<R>;
		readonly ended: DispatchSignal<mini.FinalStatus<R>>;
	}) {
		super(options);
		this.ended = frozen(
			options.ended.map((end) => {
				const final = SubscriptionStatus.fromMini(end);
				assertEliminated(
					final,
					"Active",
					"an ended subscription should not be Active",
				);
				return final;
			}),
		);
	}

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

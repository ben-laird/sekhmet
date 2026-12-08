/**
 * The {@linkcode Subscription}: one subscriber's lightweight handle on a
 * receiver, with its own lifetime and a status it can query at any time.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import type { Lifetime } from "@sekhmet/lifetime";
import { type MainEnd, toMainOutcome } from "@/src/ending/main/convert.ts";
import type { Ending } from "@/src/ending/mini/core.ts";
import { installDispose } from "@/src/kernel/dispose.ts";
import {
	Active,
	Ended,
	type SubscriptionStatus,
	Unsubscribed,
} from "@/src/status/main/mod.ts";
import type { SubscriptionStatus as MiniSubscriptionStatus } from "@/src/status/mini/core.ts";

/**
 * One subscriber's handle on a receiver. It is its own `Lifetime`, owned by
 * nothing: the stream's end reaching it ends it with `Ended(outcome)`, and
 * {@linkcode Subscription.close} ends it with `Unsubscribed()`, whichever
 * comes first. Either way its observer is detached and hears nothing more.
 *
 * Get one from a receiver's `subscribe`. It is covariant in `R`.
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
export class Subscription<out R = Ending> {
	readonly #lifetime: Lifetime<undefined, undefined>;
	readonly #status: () => MiniSubscriptionStatus<R>;

	/**
	 * Wraps a subscription's lifetime and the status it reads. A receiver's
	 * `subscribe` builds it.
	 *
	 * @param options The subscription's lifetime, and what reads its status
	 */
	constructor({
		lifetime,
		status,
	}: {
		readonly lifetime: Lifetime<undefined, undefined>;
		readonly status: () => MiniSubscriptionStatus<R>;
	}) {
		this.#lifetime = lifetime;
		this.#status = status;
	}

	/**
	 * Reads where the subscription is: `Active()` while it hears its
	 * receiver, then `Ended(outcome)` or `Unsubscribed()` for good. It
	 * changes before the observer hears the `Ended` signal, never after. A
	 * main status, holding a main `Outcome` of a main end.
	 *
	 * @returns The status
	 */
	status(): SubscriptionStatus<MainEnd<R>> {
		return match(this.#status())({
			Active: () => Active<MainEnd<R>>(),
			Ended: (outcome) => Ended(toMainOutcome(outcome)),
			Unsubscribed: () => Unsubscribed<MainEnd<R>>(),
		});
	}

	/**
	 * Stops hearing the receiver: the status becomes `Unsubscribed()` and
	 * the observer hears nothing more. Idempotent, and a no-op once the
	 * stream's end has ended the subscription. The receiver and its other
	 * subscribers are untouched.
	 */
	close(): void {
		this.#lifetime.end(undefined);
	}

	/**
	 * The subscription's own lifetime, to adopt into a tree of your own or
	 * to defer cleanups on. Its cause carries nothing: read how it ended
	 * from {@linkcode Subscription.status}. Ending it from outside
	 * unsubscribes it: the status reads `Unsubscribed()`.
	 *
	 * @returns The lifetime
	 */
	lifetime(): Lifetime<undefined, undefined> {
		return this.#lifetime;
	}

	/** Closes the subscription at the end of a `using` scope. */
	declare readonly [Symbol.dispose]: () => void;

	static {
		installDispose({
			target: Subscription.prototype,
			dispose: function (this: Subscription<unknown>): void {
				this.close();
			},
		});
	}
}

/**
 * The {@linkcode Subscription}: one subscriber's lightweight handle on a
 * receiver, with its own lifetime and a status it can query at any time.
 *
 * @module
 */

import type { Lifetime } from "@sekhmet/lifetime";
import { installDispose } from "@/src/kernel/dispose.ts";
import { SubscriptionStatus, Unsubscribed } from "@/src/status/main/mod.ts";
import type { SubscriptionStatus as MiniSubscriptionStatus } from "@/src/status/mini/core.ts";

/**
 * One subscriber's handle on a receiver. It is its own `Lifetime`, owned by
 * nothing: a terminal reaching it ends it with `Ended(terminal)`, and
 * {@linkcode Subscription.close} ends it with `Unsubscribed()`, whichever
 * comes first. Either way its observer is detached and hears nothing more.
 *
 * Get one from a receiver's `subscribe`. It is covariant in `E`.
 *
 * @template E The type of the error a failure holds
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { isNext, unwrapNext } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * {
 * 	using subscription = receiver.subscribe((signal) => {
 * 		if (isNext(signal)) heard.push(unwrapNext(signal));
 * 	});
 * 	sender.send(1);
 * 	assertEquals(subscription.status().isActive(), true);
 * }
 * sender.send(2);
 * assertEquals(heard, [1]);
 * ```
 */
export class Subscription<out E = never> {
	readonly #lifetime: Lifetime<undefined, MiniSubscriptionStatus<unknown>>;
	readonly #status: () => MiniSubscriptionStatus<E>;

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
		readonly lifetime: Lifetime<undefined, MiniSubscriptionStatus<unknown>>;
		readonly status: () => MiniSubscriptionStatus<E>;
	}) {
		this.#lifetime = lifetime;
		this.#status = status;
	}

	/**
	 * Reads where the subscription is: `Active()` while it hears its
	 * receiver, then `Ended(terminal)` or `Unsubscribed()` for good. It
	 * changes before the observer hears the terminal, never after.
	 *
	 * @returns The status
	 */
	status(): SubscriptionStatus<E> {
		return SubscriptionStatus.fromMini(this.#status());
	}

	/**
	 * Stops hearing the receiver: the status becomes `Unsubscribed()` and
	 * the observer hears nothing more. Idempotent, and a no-op once a
	 * terminal has ended the subscription. The receiver and its other
	 * subscribers are untouched.
	 */
	close(): void {
		this.#lifetime.end(Unsubscribed());
	}

	/**
	 * The subscription's own lifetime, to adopt into a tree of your own or
	 * to defer cleanups on. Its cause is the status it ended with, its
	 * error type erased (so a `Subscription` stays covariant in `E`).
	 * Ending it from outside, whatever the cause, unsubscribes it: the
	 * status reads `Unsubscribed()`.
	 *
	 * @returns The lifetime
	 */
	lifetime(): Lifetime<undefined, MiniSubscriptionStatus<unknown>> {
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

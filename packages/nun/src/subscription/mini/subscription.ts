/**
 * The mini {@linkcode Subscription}: one subscriber's lightweight handle on
 * a receiver, with its own lifetime and a mini status it can query at any
 * time.
 *
 * @module
 */

import type { Lifetime } from "@sekhmet/lifetime";
import type { Ending } from "@/src/ending/mini/core.ts";
import { installDispose } from "@/src/kernel/dispose.ts";
import type { SubscriptionStatus } from "@/src/status/mini/core.ts";

/**
 * One subscriber's handle on a receiver. It is its own `Lifetime`, owned by
 * nothing: the stream's end reaching it ends it with `Ended(outcome)`, and
 * {@linkcode Subscription.close} ends it with `Unsubscribed()`, whichever
 * comes first. Either way its observer is detached and hears nothing more.
 *
 * Get one from mini's `subscribe`; its constructor is internal. Main's
 * `subscribe` hands out the main `Subscription`, whose status is main. It
 * is covariant in `R`.
 *
 * @template R The type of the end
 *
 * @example
 * ```ts
 * import { channel, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { inspect } from "@sekhmet/nun/signal/mini";
 * import { isActive } from "@sekhmet/nun/status/mini";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * {
 * 	using subscription = subscribe(receiver, (signal) => {
 * 		inspect(signal, (value) => void heard.push(value));
 * 	});
 * 	sender.send(1);
 * 	assertEquals(isActive(subscription.status()), true);
 * }
 * sender.send(2);
 * assertEquals(heard, [1]);
 * ```
 */
export class Subscription<out R = Ending> {
	readonly #lifetime: Lifetime<undefined, undefined>;
	readonly #status: () => SubscriptionStatus<R>;

	/**
	 * Internal: wraps a subscription's lifetime and the status it reads. A
	 * receiver's `subscribe` builds it; nothing else should.
	 *
	 * @param options The subscription's lifetime, and what reads its status
	 */
	constructor({
		lifetime,
		status,
	}: {
		readonly lifetime: Lifetime<undefined, undefined>;
		readonly status: () => SubscriptionStatus<R>;
	}) {
		this.#lifetime = lifetime;
		this.#status = status;
	}

	/**
	 * Reads where the subscription is: `Active()` while it hears its
	 * receiver, then `Ended(outcome)` or `Unsubscribed()` for good. It
	 * changes before the observer hears the `Ended` signal, never after.
	 *
	 * @returns The status
	 */
	status(): SubscriptionStatus<R> {
		return this.#status();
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

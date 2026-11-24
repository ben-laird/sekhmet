/**
 * The {@linkcode Subscription}: one subscriber's lightweight handle on a
 * receiver, with its own lifetime and a status it can query at any time.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import type { EndReport, Lifetime } from "@sekhmet/lifetime";
import { installDispose } from "@/src/kernel/dispose.ts";
import {
	Active,
	SubscriptionStatus,
	Unsubscribed,
} from "@/src/status/main/mod.ts";
import type { SubscriptionStatus as MiniSubscriptionStatus } from "@/src/status/mini/core.ts";

/**
 * One subscriber's handle on a receiver. It is its own `Lifetime`, owned by
 * nothing: a terminal reaching it ends it with `Ended(terminal)`, and
 * {@linkcode Subscription.close} ends it with `Unsubscribed()`, whichever
 * comes first. Either way its observer is detached and hears nothing more.
 *
 * Get one from a receiver's `subscribe`.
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
export class Subscription {
	readonly #lifetime: Lifetime<undefined, MiniSubscriptionStatus>;

	/**
	 * Wraps a subscription's lifetime. A receiver's `subscribe` builds it;
	 * the lifetime's cause is the status it ends in.
	 *
	 * @param lifetime The subscription's lifetime
	 */
	constructor(lifetime: Lifetime<undefined, MiniSubscriptionStatus>) {
		this.#lifetime = lifetime;
	}

	/**
	 * Reads where the subscription is: `Active()` while it hears its
	 * receiver, then `Ended(terminal)` or `Unsubscribed()` for good. It
	 * changes before the observer hears the terminal, never after.
	 *
	 * @returns The status
	 */
	status(): SubscriptionStatus {
		return match(this.#lifetime.phase())({
			Alive: () => Active(),
			Ending: (cause) => SubscriptionStatus.fromMini(cause),
			Ended: (report) => SubscriptionStatus.fromMini(causeOf(report)),
		});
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
	 * to defer cleanups on. Its cause is the status it ends in.
	 *
	 * @returns The lifetime
	 */
	lifetime(): Lifetime<undefined, MiniSubscriptionStatus> {
		return this.#lifetime;
	}

	/** Closes the subscription at the end of a `using` scope. */
	declare readonly [Symbol.dispose]: () => void;

	static {
		installDispose({
			target: Subscription.prototype,
			dispose: function (this: Subscription): void {
				this.close();
			},
		});
	}
}

function causeOf<C>(report: EndReport<C>): C {
	return match(report)({
		Ok: (cause) => cause,
		Err: (failure) => failure.cause,
	});
}

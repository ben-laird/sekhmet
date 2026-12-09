/**
 * The mini {@linkcode Subscription}: one subscriber's lightweight handle on
 * a receiver, with its own lifetime and a mini status it can query at any
 * time.
 *
 * @module
 */

import type { DispatchSignal } from "@sekhmet/dispatch";
import type { Eliminate, Enum } from "@sekhmet/enum/core/mini";
import type { Lifetime } from "@sekhmet/lifetime";
import type { Ending } from "@/src/ending/mini/core.ts";
import { installDispose } from "@/src/kernel/dispose.ts";
import type {
	SubscriptionStatus,
	SubscriptionStatusVariants,
} from "@/src/status/mini/core.ts";

/**
 * How a subscription finished: its {@linkcode SubscriptionStatus} narrowed
 * past `Active`, so `Ended(outcome)` or `Unsubscribed()`. It is what
 * {@linkcode Subscription.ended} dispatches, the type
 * `eliminate(status, "Active")` narrows to, so the status's predicates and
 * unwraps work on it, and enum's `match` takes it with the `Ended` and
 * `Unsubscribed` arms alone. It is covariant in `R`.
 *
 * @template R The type of the end
 *
 * @example
 * ```ts
 * import { channel, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { isUnsubscribed } from "@sekhmet/nun/status/mini";
 * import type { FinalStatus } from "@sekhmet/nun/subscription/mini";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const subscription = subscribe(receiver, () => {});
 * subscription.close();
 *
 * const finals: FinalStatus[] = [];
 * subscription.ended.whenDispatched((end) => void finals.push(end));
 * assertEquals(finals.map(isUnsubscribed), [true]);
 * ```
 */
export type FinalStatus<R = Ending> = Enum<
	Eliminate<SubscriptionStatusVariants<R>, "Active">
> &
	SubscriptionStatus<R>;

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
	/**
	 * Dispatches once, with how the subscription finished: its
	 * {@linkcode FinalStatus}, `Ended(outcome)` (`Ended(Panicked(payload))` when its own
	 * observer threw, which the panic hook still reports) or
	 * `Unsubscribed()`, never `Active()`. A listener added later hears it at
	 * once, so a supervisor can tie a failure to the sink it came from.
	 *
	 * It dispatches as the subscription's lifetime starts ending (its
	 * `ending`), so it leads the stream as the status does: the status
	 * already reads the same end, and `ended` comes before the lifetime's
	 * cleanups, before the observer hears an `Ended` signal, and before the
	 * receiver's presence hears this subscription leave. On a stream that
	 * already ended, it has dispatched by the time `subscribe` returns.
	 *
	 * @example
	 * ```ts
	 * import { channel, subscribe } from "@sekhmet/nun/receiver/mini";
	 * import { isEndedAnd } from "@sekhmet/nun/status/mini";
	 * import { definePanicRuntime } from "@sekhmet/panic/mini";
	 * import { isPanicked } from "@sekhmet/panic/outcome/mini";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const panics = definePanicRuntime();
	 * panics.setHook(() => {}); // keep the example quiet
	 * const { sender, receiver } = channel<number>({ panics });
	 * const sink = subscribe(receiver, () => {
	 * 	throw new Error("the sink broke");
	 * });
	 * let failed = false;
	 * sink.ended.whenDispatched((end) => {
	 * 	failed = isEndedAnd(end, isPanicked);
	 * });
	 *
	 * sender.send(1);
	 * assertEquals(failed, true);
	 * ```
	 */
	readonly ended: DispatchSignal<FinalStatus<R>>;
	readonly #lifetime: Lifetime<undefined, undefined>;
	readonly #status: () => SubscriptionStatus<R>;

	/**
	 * Internal: wraps a subscription's lifetime, the status it reads, and
	 * the signal of its final status. A receiver's `subscribe` builds it;
	 * nothing else should.
	 *
	 * @param options The subscription's lifetime, what reads its status, and
	 *   what dispatches its final status
	 */
	constructor({
		lifetime,
		status,
		ended,
	}: {
		readonly lifetime: Lifetime<undefined, undefined>;
		readonly status: () => SubscriptionStatus<R>;
		readonly ended: DispatchSignal<FinalStatus<R>>;
	}) {
		this.#lifetime = lifetime;
		this.#status = status;
		this.ended = ended;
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
	 * to defer cleanups on. Its cause carries nothing: hear how it ended
	 * from {@linkcode Subscription.ended}, or read
	 * {@linkcode Subscription.status}. Ending it from outside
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

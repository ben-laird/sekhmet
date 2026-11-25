/**
 * The `Receiver` class and what every receiver does: `subscribe`, `close`,
 * `lifetime`, and `iterate` for `for await`.
 *
 * @module
 */

import { isolate } from "@sekhmet/enum/core/mini";
import { Lifetime, type LifetimePanics } from "@sekhmet/lifetime";
import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import { installDispose } from "@/src/kernel/dispose.ts";
import type { Detach, Observer } from "@/src/kernel/nun.ts";
import type { Closer, Signal } from "@/src/signal/mini/core.ts";
import { isTerminal } from "@/src/signal/mini/predicates.ts";
import {
	Active,
	Ended,
	type SubscriptionStatus,
	Unsubscribed,
} from "@/src/status/mini/core.ts";
import { isActive } from "@/src/status/mini/predicates.ts";
import { Subscription } from "@/src/subscription/subscription.ts";

export type { Detach, Observer } from "@/src/kernel/nun.ts";

/**
 * What a receiver is made of. None of it can send: a receiver's params are
 * read capabilities only, so a receiver never leads back to its node.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 */
export interface ReceiverParams<T, E = never> {
	/** Attaches an observer to the node, with no lifetime of its own. */
	readonly observe: (observer: Observer<T, E>) => Detach;
	/**
	 * The receiver's own lifetime; ending it closes the receiver, with the
	 * cause as the `Closed` signal's `by`.
	 */
	readonly lifetime: Lifetime<undefined, Closer>;
	/** The panic runtime its subscriptions' lifetimes run under. */
	readonly panics: LifetimePanics;
}

/**
 * The read-only view of a node: anyone may subscribe to it, and each
 * subscription is a lightweight handle. It carries no way to send, and it
 * is covariant in `T`: a `Receiver<"a">` is a `Receiver<string>`.
 *
 * A receiver is its own `Lifetime`, owned by nothing. Closing it delivers
 * `Closed({ by: "receiver" })` to its subscribers; its sender's sends are
 * refused from then on. When its stream ends, nothing happens to the
 * receiver itself: it closes only when told to.
 *
 * Consume it with `subscribe` (a synchronous listener) or `for await` (the
 * async edge). Every combinator returns a new receiver.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun/channel";
 * import { map, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { isNext, unwrapNext } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(map(receiver, (n) => n * 2), (signal) => {
 * 	if (isNext(signal)) heard.push(unwrapNext(signal));
 * });
 *
 * sender.send(21);
 * assertEquals(heard, [42]);
 * ```
 */
export class Receiver<out T, out E = never> extends Struct<
	ReceiverParams<T, E>
> {
	/**
	 * Iterates the receiver's signals: `for await (const signal of
	 * receiver)`. See {@linkcode iterate}.
	 *
	 * @returns An async iterator over its signals
	 */
	[Symbol.asyncIterator](): AsyncIterableIterator<Signal<T, E>, undefined> {
		return iterate(this);
	}

	/** Closes the receiver at the end of a `using` scope. */
	declare readonly [Symbol.dispose]: () => void;

	static {
		installDispose({
			target: Receiver.prototype,
			dispose: function (this: Receiver<unknown, unknown>): void {
				close(this);
			},
		});
	}
}

/**
 * Subscribes an observer: it hears every signal from now on, in order,
 * synchronously, until a terminal reaches it or the subscription closes.
 * On a receiver whose stream already ended, it hears that terminal at once.
 *
 * The subscription's status leads the stream: a terminal ends the
 * subscription (`Ended(terminal)`) before the observer hears it. An
 * observer that throws is a panic, reported through the runtime's hook;
 * the other observers still hear the signal.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The receiver
 * @param observer What hears each signal
 * @returns The subscription
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { channel } from "@sekhmet/nun/channel";
 * import { subscribe } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * const subscription = subscribe(receiver, (signal) => void heard.push(unionKinds(signal)));
 *
 * sender.send(1);
 * sender.done();
 * assertEquals(heard, ["Next", "Done"]);
 * assertEquals(unionKinds(subscription.status()), "Ended");
 * ```
 */
export function subscribe<T, E>(
	self: Receiver<T, E>,
	observer: Observer<T, E>,
): Subscription<E> {
	const { observe, panics } = getStructParams(self);
	const lifetime = new Lifetime<undefined, SubscriptionStatus<unknown>>({
		value: undefined,
		panics,
		disposeCause: Unsubscribed(),
	});
	let ending: SubscriptionStatus<E> | undefined;
	const alive = (): boolean => isolate(lifetime.phase(), "Alive");
	const detach = observe((signal) => {
		if (!alive()) {
			return;
		}
		if (isTerminal(signal)) {
			ending = Ended(signal);
			lifetime.end(ending);
		}
		observer(signal);
	});
	lifetime.defer(() => {
		detach();
	});
	return new Subscription<E>({
		lifetime,
		status: () => {
			if (alive()) {
				return Active();
			}
			return ending ?? Unsubscribed();
		},
	});
}

/**
 * Closes the receiver: ends its lifetime, which delivers
 * `Closed({ by: "receiver" })` to its subscribers and, for a receiver a
 * combinator made, stops it hearing its sources. Idempotent. The sources,
 * and any sender, are untouched, though a sender's sends are refused from
 * then on.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The receiver
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { channel } from "@sekhmet/nun/channel";
 * import { close, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: unknown[] = [];
 * subscribe(receiver, (signal) => void heard.push(unionKinds(signal)));
 *
 * close(receiver);
 * close(receiver);
 * assertEquals(heard, ["Closed"]);
 * assertEquals(unionKinds(sender.send(1)), "Err");
 * ```
 */
export function close<T, E>(self: Receiver<T, E>): void {
	getStructParams(self).lifetime.end("receiver");
}

/**
 * The receiver's own lifetime, to adopt into a tree of your own or to
 * defer cleanups on. Its cause is who closed it.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The receiver
 * @returns The lifetime
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { channel } from "@sekhmet/nun/channel";
 * import { close, lifetime } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * close(receiver);
 * assertEquals(unionKinds(lifetime(receiver).phase()), "Ended");
 * ```
 */
export function lifetime<T, E>(
	self: Receiver<T, E>,
): Lifetime<undefined, Closer> {
	return getStructParams(self).lifetime;
}

/**
 * The async edge: iterates the receiver's signals with `for await`, a
 * terminal included, then stops. It subscribes when called and buffers
 * signals until they are read, without bound; breaking out of the loop
 * closes its subscription. It never rejects.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The receiver
 * @returns An async iterator over its signals
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { channel } from "@sekhmet/nun/channel";
 * import { iterate } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const signals = iterate(receiver);
 * sender.send(1);
 * sender.close();
 *
 * const kinds: string[] = [];
 * for await (const signal of signals) kinds.push(unionKinds(signal));
 * assertEquals(kinds, ["Next", "Closed"]);
 * ```
 */
export function iterate<T, E>(
	self: Receiver<T, E>,
): AsyncIterableIterator<Signal<T, E>, undefined> {
	const queue: Signal<T, E>[] = [];
	const waiting: (() => void)[] = [];
	const subscription = subscribe(self, (signal) => {
		queue.push(signal);
		for (const wake of waiting.splice(0)) {
			wake();
		}
	});
	const finished: IteratorReturnResult<undefined> = {
		done: true,
		value: undefined,
	};
	const iterator: AsyncIterableIterator<Signal<T, E>, undefined> = {
		next: async () => {
			for (;;) {
				const signal = queue.shift();
				if (signal !== undefined) {
					return { done: false, value: signal };
				}
				if (!isActive(subscription.status())) {
					return finished;
				}
				await new Promise<void>((resolve) => {
					waiting.push(resolve);
				});
			}
		},
		return: () => {
			subscription.close();
			queue.length = 0;
			for (const wake of waiting.splice(0)) {
				wake();
			}
			return Promise.resolve(finished);
		},
		[Symbol.asyncIterator]: () => iterator,
	};
	return iterator;
}

/**
 * The `Receiver` class and what every receiver does: `subscribe`, `close`,
 * `lifetime`, and `values` for `for await`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { isSome, type Option, unwrap } from "@sekhmet/enum/option/mini";
import type { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { type Outcome, resume } from "@sekhmet/panic/outcome/mini";
import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import { type Vow, vowWithResolver } from "@sekhmet/vow/mini";
import type { Ending } from "@/src/ending/mini/core.ts";
import { installDispose } from "@/src/kernel/dispose.ts";
import {
	type CLOSED,
	type Detach,
	OBSERVE,
	type Observer,
} from "@/src/kernel/nun.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import type { Subscription } from "@/src/subscription/subscription.ts";
import { attach } from "./attach.ts";
import { errOf } from "./failure.ts";

export type { Detach, Observer } from "@/src/kernel/nun.ts";

/**
 * What a receiver is made of. None of it can send: a receiver's params are
 * read capabilities only, so a receiver never leads back to its node. Its
 * way to observe the node and its closer are keyed by symbols no public
 * module exports, so `subscribe` is the one way in, and a view's closer is
 * the one nun gave it.
 *
 * @template T The type of the values
 * @template R The type of the end
 */
export interface ReceiverParams<T, R = Ending> {
	/** Internal: attaches an observer to the node, with no lifetime of its own. */
	readonly [OBSERVE]: (observer: Observer<T, R>) => Detach;
	/**
	 * The receiver's own lifetime; ending it, with any cause, closes the
	 * receiver with `by: "receiver"`.
	 */
	readonly lifetime: Lifetime<undefined, undefined>;
	/** The panic runtime its subscriptions' lifetimes run under. */
	readonly panics: PanicBoundary;
	/**
	 * Internal: the end closing the receiver delivers, in its end type:
	 * `Closed({ by: "receiver" })` for an `Ending`,
	 * `Ok(Closed({ by: "receiver" }))` for `failFast`'s `Result`. `None`
	 * when the receiver ended as it was built, its operator having panicked.
	 */
	readonly [CLOSED]: Option<R>;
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
 * @template R The type of the end
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun/channel";
 * import { map, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { inspect } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(map(receiver, (n) => n * 2), (signal) => {
 * 	inspect(signal, (n) => void heard.push(n));
 * });
 *
 * sender.send(21);
 * assertEquals(heard, [42]);
 * ```
 */
export class Receiver<out T, out R = Ending> extends Struct<
	ReceiverParams<T, R>
> {
	/**
	 * Iterates the receiver's values: `for await (const value of
	 * receiver)`. It is {@linkcode values} with the defaults: a panic
	 * rejects the loop, and a break closes its subscription.
	 *
	 * @returns An async iterator over its values, with `ended`
	 */
	[Symbol.asyncIterator](): Values<T, R> {
		return values(this);
	}

	/** Closes the receiver at the end of a `using` scope. */
	declare readonly [Symbol.dispose]: () => void;

	/**
	 * Type-only, never set: the receiver's value and end types, which
	 * {@linkcode ReceiverValue} and {@linkcode ReceiverEnd} read. Inferring
	 * them from the signals instead is ambiguous: `Next` and `Ended` both
	 * hold one payload.
	 */
	declare readonly "~types"?: { readonly value: T; readonly end: R };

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
 * The type of the values a receiver hears.
 *
 * @template A The receiver type
 */
export type ReceiverValue<A> = A extends {
	readonly "~types"?: { readonly value: infer T };
}
	? T
	: never;

/**
 * The type of the end a receiver hears.
 *
 * @template A The receiver type
 */
export type ReceiverEnd<A> = A extends {
	readonly "~types"?: { readonly end: infer R };
}
	? R
	: never;

/**
 * Subscribes an observer: it hears every signal from now on, in order,
 * synchronously, until a terminal reaches it or the subscription closes.
 * On a receiver whose stream already ended, it hears that terminal at once.
 *
 * The subscription's status leads the stream: a terminal ends the
 * subscription (`Ended(terminal)`) before the observer hears it. An
 * observer that throws is a panic, reported through the runtime's hook,
 * and is unsubscribed: its status becomes `Ended(Panicked(payload))` and it
 * hears nothing more. The other observers still hear the signal.
 *
 * @template T The type of the values
 * @template R The type of the end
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
 * assertEquals(heard, ["Next", "Ended"]);
 * assertEquals(unionKinds(subscription.status()), "Ended");
 * ```
 */
export function subscribe<T, R>(
	self: Receiver<T, R>,
	observer: (signal: Signal<T, R>) => void,
): Subscription<R> {
	const params = getStructParams(self);
	return attach({ observe: params[OBSERVE], observer, panics: params.panics });
}

/**
 * Closes the receiver: ends its lifetime, which delivers
 * `Closed({ by: "receiver" })` to its subscribers and, for a receiver a
 * combinator made, stops it hearing its sources. Idempotent. The sources,
 * and any sender, are untouched, though a sender's sends are refused from
 * then on.
 *
 * @template T The type of the values
 * @template R The type of the end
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
 * assertEquals(heard, ["Ended"]);
 * assertEquals(unionKinds(sender.send(1)), "Err");
 * ```
 */
export function close<T, R>(self: Receiver<T, R>): void {
	getStructParams(self).lifetime.end(undefined);
}

/**
 * The receiver's own lifetime, to adopt into a tree of your own or to
 * defer cleanups on. Its cause carries nothing: however it ends, the
 * receiver closes with `by: "receiver"`, so adopt it into a parent with
 * any cause with `fromParent: () => undefined`.
 *
 * @template T The type of the values
 * @template R The type of the end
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
export function lifetime<T, R>(
	self: Receiver<T, R>,
): Lifetime<undefined, undefined> {
	return getStructParams(self).lifetime;
}

/**
 * How the async edge reads a receiver: {@linkcode values}'s options.
 */
export interface ValuesOptions {
	/**
	 * Also reject the loop when the stream ends with an `Err`
	 * (`failFast`'s `Ok(Err(error))`), with the error. By default the loop
	 * just finishes, and `ended` holds the `Err`.
	 */
	readonly rejectErr?: boolean;
	/**
	 * Keep the subscription when the loop breaks (`return`), so `ended`
	 * still settles when the stream ends. By default a break closes it.
	 */
	readonly preventCancel?: boolean;
}

/**
 * The async edge's iterator: it yields each value, and carries the stream's
 * end as `ended`, so nothing is lost and nothing needs to throw.
 *
 * @template T The type of the values
 * @template R The type of the end
 */
export interface Values<T, R> extends AsyncIterableIterator<T, undefined> {
	/**
	 * The stream's end: resolves with its outcome when the stream ends. It
	 * stays pending if the loop breaks first and its subscription closes.
	 */
	readonly ended: Vow<Outcome<R>>;
	/**
	 * Ends the loop early (`break`): closes the subscription, unless
	 * `preventCancel` was set.
	 *
	 * @returns The finished result
	 */
	return(): Promise<IteratorResult<T, undefined>>;
}

/**
 * The async edge: iterates the receiver's values with `for await`, then
 * finishes when the stream ends. It subscribes when called, not when the
 * loop starts, and buffers values until they are read, without bound. The
 * end is `ended`, a `Vow` of its outcome.
 *
 * - **A panic rejects the loop** with its payload, once the values before
 *   it are read, so a panic doesn't vanish when nobody reads `ended`.
 * - **An `Err` end** (`failFast`'s) finishes the loop, unless `rejectErr`
 *   is set: then it rejects with the error.
 * - **Breaking out of the loop** closes its subscription, unless
 *   `preventCancel` is set.
 *
 * `for await (const value of receiver)` is `values(receiver)` with the
 * defaults.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver
 * @param options Whether an `Err` rejects, and whether a break cancels
 * @returns An async iterator over its values, with `ended`
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, values } from "@sekhmet/nun/receiver/mini";
 * import { isOk } from "@sekhmet/panic/outcome/mini";
 * import { wait } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const numbers = values(receiver);
 * sender.send(1);
 * sender.send(2);
 * sender.done();
 *
 * const heard: number[] = [];
 * for await (const n of numbers) heard.push(n);
 * assertEquals(heard, [1, 2]);
 * assertEquals(isOk(await wait(numbers.ended)), true);
 * ```
 */
export function values<T, R>(
	self: Receiver<T, R>,
	options?: ValuesOptions,
): Values<T, R> {
	const { rejectErr = false, preventCancel = false } = options ?? {};
	const queue: { readonly value: T }[] = [];
	const waiting: (() => void)[] = [];
	const { vow: ended, resolve } = vowWithResolver<Outcome<R>>();
	let end: { readonly outcome: Outcome<R> } | undefined;
	let finished = false;
	const wake = (): void => {
		for (const waiter of waiting.splice(0)) {
			waiter();
		}
	};
	const subscription = subscribe(self, (signal) => {
		match(signal)({
			Next: (value) => {
				if (!finished) queue.push({ value });
				wake();
			},
			Ended: (outcome) => {
				end = { outcome };
				resolve(outcome);
				wake();
			},
		});
	});
	const done: IteratorReturnResult<undefined> = {
		done: true,
		value: undefined,
	};
	const iterator: Values<T, R> = {
		ended,
		next: async () => {
			for (;;) {
				const item = queue.shift();
				if (item !== undefined) {
					return { done: false, value: item.value };
				}
				if (finished) {
					return done;
				}
				if (end !== undefined) {
					finished = true;
					// A panic is rethrown, so the loop rejects with its payload
					resume(end.outcome);
					const error = errOf(end.outcome);
					if (rejectErr && isSome(error)) {
						throw unwrap(error);
					}
					return done;
				}
				await new Promise<void>((settle) => {
					waiting.push(settle);
				});
			}
		},
		return: () => {
			finished = true;
			queue.length = 0;
			if (!preventCancel) {
				subscription.close();
			}
			wake();
			return Promise.resolve(done);
		},
		[Symbol.asyncIterator]: () => iterator,
	};
	return iterator;
}

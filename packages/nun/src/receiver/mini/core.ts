/**
 * The `Receiver` class and what every receiver does: `subscribe`, `close`,
 * `lifetime`, and `values` for `for await`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { isSome, unwrap } from "@sekhmet/enum/option/mini";
import type { Lifetime } from "@sekhmet/lifetime";
import { type Outcome, resume } from "@sekhmet/panic/outcome/mini";
import type { Sealed, sealed } from "@sekhmet/primordials/seal";
import { Struct, type struct } from "@sekhmet/primordials/struct";
import { type Vow, vowWithResolver } from "@sekhmet/vow/mini";
import type { Ending } from "@/src/ending/mini/core.ts";
import { installDispose } from "@/src/kernel/dispose.ts";
import {
	type Held,
	installReceiver,
	openReceiver,
	RECEIVER_PLACEHOLDER,
	type ReceiverKernel,
} from "@/src/kernel/seal.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import type { Subscription } from "@/src/subscription/mini/subscription.ts";
import { attach } from "./attach.ts";
import { errOf } from "./failure.ts";

/**
 * What a receiver is made of, as its struct params show it: one sealed box,
 * which only nun's own code opens. The box holds the receiver's intrinsics
 * (its node's way to observe, its census, audience, lifetime, panic
 * runtime, closer and tracer), so neither `getStructParams`, symbol keys
 * nor spread params reach them, and a receiver never leads back to its
 * node's write side (nun R32). Its type names what the box holds, so nun
 * opens a receiver's box as its own `T` and `R`; a box made before the
 * receiver's real one opens to nothing, hence `undefined`.
 *
 * @template T The type of the receiver's values
 * @template R The type of its end
 */
export interface ReceiverParams<out T, out R> {
	/** The receiver's box, which opens for this receiver alone. */
	readonly [sealed]: Sealed<Held<ReceiverKernel<T, R>> | undefined>;
}

/**
 * A receiver's struct slot, typed by its own `T` and `R` and read-only,
 * so the receiver stays covariant in both (nun R32).
 *
 * @template T The type of the values
 * @template R The type of the end
 */
export interface Receiver<out T, out R = Ending> {
	/** The receiver's params: its one sealed box. */
	readonly [struct]: ReceiverParams<T, R>;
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
 * async edge). Every combinator returns a new receiver. Its constructor is
 * internal: get a receiver from `channel`, a combinator or `operator`.
 *
 * @template T The type of the values
 * @template R The type of the end
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, map, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(map(receiver, (n) => n * 2), (signal) => {
 * 	match(signal)({
 * 		Next: (n) => void heard.push(n),
 * 		Ended: () => undefined,
 * 	});
 * });
 *
 * sender.send(21);
 * assertEquals(heard, [42]);
 * ```
 */
// biome-ignore lint/suspicious/noUnsafeDeclarationMerging: the merged interface types the struct slot by the receiver's own parameters, since isolatedDeclarations forbids a computed class key
export class Receiver<out T, out R = Ending> extends Struct<
	ReceiverParams<unknown, unknown>
> {
	/**
	 * Internal: nun builds every receiver, from params only its own code
	 * makes. Anything else, another receiver's params or a spread of them
	 * included, panics with `nun/ForeignView`.
	 *
	 * @param params What nun built the receiver from
	 */
	constructor(params: ReceiverParams<T, R>) {
		// Struct assigns what it is given, which a planted setter would hear
		super(RECEIVER_PLACEHOLDER);
		installReceiver({ view: this, params });
	}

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
 * The type of the values a receiver hears, read from what its async
 * iterator yields.
 *
 * @template A The receiver type
 */
export type ReceiverValue<A> = A extends {
	[Symbol.asyncIterator](): Values<infer T, unknown>;
}
	? T
	: never;

/**
 * The type of the end a receiver hears, read from its async iterator's
 * `ended`.
 *
 * @template A The receiver type
 */
export type ReceiverEnd<A> = A extends {
	[Symbol.asyncIterator](): Values<unknown, infer R>;
}
	? R
	: never;

/**
 * Subscribes an observer: it hears every signal from now on, in order,
 * synchronously, until a terminal reaches it or the subscription closes.
 * On a receiver whose stream already ended, it hears that terminal at once,
 * during `subscribe`.
 *
 * The observer is handed its own subscription, the one `subscribe`
 * returns, as its second argument, so it can close it: to hear one
 * message, say. It exists before the observer hears anything, even the
 * terminal of an already-ended stream. An observer that closes it hears
 * nothing more; the other observers still hear every signal. An observer
 * that takes only the signal, `(signal) => …`, is one too.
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
 * @param observer What hears each signal, handed its own subscription
 * @returns The subscription
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { channel, subscribe } from "@sekhmet/nun/receiver/mini";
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
 *
 * @example Hear one message, then close
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { channel, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { isNext, unwrap } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * const once = subscribe(receiver, (signal, subscription) => {
 * 	if (isNext(signal)) {
 * 		heard.push(unwrap(signal));
 * 		subscription.close();
 * 	}
 * });
 *
 * sender.send(1);
 * sender.send(2);
 * assertEquals(heard, [1]);
 * assertEquals(unionKinds(once.status()), "Unsubscribed");
 * ```
 */
export function subscribe<T, R>(
	self: Receiver<T, R>,
	observer: (signal: Signal<T, R>, subscription: Subscription<R>) => void,
): Subscription<R> {
	const { observe, panics } = openReceiver(self);
	return attach({ observe, observer, panics });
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
 * import { channel, close, subscribe } from "@sekhmet/nun/receiver/mini";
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
	openReceiver(self).lifetime.end();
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
 * import { channel, close, lifetime } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * close(receiver);
 * assertEquals(unionKinds(lifetime(receiver).phase()), "Ended");
 * ```
 */
export function lifetime<T, R>(self: Receiver<T, R>): Lifetime {
	return openReceiver(self).lifetime;
}

/**
 * How the async edge reads a receiver: {@linkcode values}'s options.
 */
export interface ValuesOptions {
	/**
	 * Also reject the loop when the stream ends with an `Err`
	 * (`failFast`'s `Ok(Err(error))`), with the `Err`'s value itself, not a
	 * `Panic`. By default the loop just finishes, and `ended` holds the
	 * `Err`.
	 */
	readonly rejectErr?: boolean;
	/**
	 * Pause the iterator when the loop breaks (`return`), instead of
	 * finishing it, as `ReadableStream.values({ preventCancel })` leaves its
	 * stream for another reader. The subscription stays, values keep
	 * buffering, and the next `for await` over the same iterator resumes
	 * where the last one stopped, with nothing dropped; `ended` settles when
	 * the stream ends. A paused iterator nobody resumes buffers until the
	 * stream ends: to give it up, close the receiver it reads (a view of its
	 * own, such as a `map`, when others read that receiver too).
	 *
	 * By default a break closes the subscription and finishes the iterator,
	 * and `ended` stays pending unless the stream's end had already arrived.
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
	 * stays pending if a break closed the subscription before the end
	 * arrived.
	 */
	readonly ended: Vow<Outcome<R>>;
	/**
	 * Ends the loop early (`break`): closes the subscription and finishes
	 * the iterator, unless `preventCancel` was set; then it only pauses, and
	 * the next loop resumes.
	 *
	 * @returns The finished result, for this loop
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
 *   it are read, so a panic doesn't vanish when nobody reads `ended`. It
 *   rejects once, in the loop that reaches it.
 * - **An `Err` end** (`failFast`'s) finishes the loop, unless `rejectErr`
 *   is set: then it rejects with the error.
 * - **Breaking out of the loop** closes its subscription and finishes the
 *   iterator. With `preventCancel`, a break pauses it instead: values keep
 *   buffering, and the next loop over the same iterator resumes, reading
 *   them, then the end. Close the receiver to give a paused iterator up.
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
 *
 * @example Read a header, then resume for the rest
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, values } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const lines = values(receiver, { preventCancel: true });
 * sender.send("header");
 * sender.send("row 1");
 *
 * let header: string | undefined;
 * for await (const line of lines) {
 * 	header = line;
 * 	break; // pauses: the subscription stays
 * }
 * sender.send("row 2");
 * sender.done();
 *
 * const rows: string[] = [];
 * for await (const line of lines) rows.push(line);
 * assertEquals(header, "header");
 * assertEquals(rows, ["row 1", "row 2"]);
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
			// With preventCancel a break only pauses: the next loop resumes
			if (!preventCancel) {
				finished = true;
				queue.length = 0;
				subscription.close();
				wake();
			}
			return Promise.resolve(done);
		},
		[Symbol.asyncIterator]: () => iterator,
	};
	return iterator;
}

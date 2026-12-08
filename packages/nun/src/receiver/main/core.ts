/**
 * Main's own `subscribe` and `values`, which the main `Receiver` borrows as
 * methods: where a main receiver's signals leave nun. The kernel builds
 * mini signals and outcomes, so `subscribe` hands each observer a main
 * `Signal` holding a main `Outcome`, and `values` ends with a main `Vow` of
 * a main `Outcome`. The end inside is as the stream built it: a main
 * channel's ends are main `Ending`s, and main `failFast`'s a main `Result`.
 *
 * @module
 */

import { Outcome } from "@sekhmet/panic/outcome";
import { Vow } from "@sekhmet/vow";
import { map as mapVow } from "@sekhmet/vow/mini";
import {
	type Values as MiniValues,
	type Receiver,
	subscribe as subscribeMini,
	type ValuesOptions,
	values as valuesMini,
} from "@/src/receiver/mini/core.ts";
import { Signal } from "@/src/signal/main/mod.ts";
import type { Signal as MiniSignal } from "@/src/signal/mini/core.ts";
import { Subscription } from "@/src/subscription/main/mod.ts";

/**
 * Internal: a signal as main, the main `Signal`, its end's outcome the main
 * `Outcome`. The package's public paths don't export it.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param signal The mini signal
 * @returns The main signal
 */
export function toMainSignal<T, R>(signal: MiniSignal<T, R>): Signal<T, R> {
	return Signal.fromMini(signal);
}

/**
 * Subscribes an observer: it hears every signal from now on, in order,
 * synchronously, until the stream's end reaches it or the subscription
 * closes. On a receiver whose stream already ended, it hears that end at
 * once. Each signal is a main `Signal`, whose end is a main `Outcome` of
 * the stream's end: a main `Ending` from a main channel, or the main
 * `Result` main `failFast` ends with.
 *
 * The subscription's status leads the stream: the end ends the
 * subscription (`Ended(outcome)`) before the observer hears it. An
 * observer that throws is a panic, reported through the runtime's hook,
 * and is unsubscribed: its status becomes `Ended(Panicked(payload))` and
 * it hears nothing more. The other observers still hear the signal.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver
 * @param observer What hears each signal
 * @returns The subscription, a main one whose status is main
 *
 * @example
 * ```ts
 * import { match } from "@sekhmet/enum/core/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * const subscription = receiver.subscribe((signal) => {
 * 	heard.push(match(signal)({
 * 		Next: (n) => `next ${n}`,
 * 		Ended: (outcome) => (outcome.unwrap().isDone() ? "done" : "closed"),
 * 	}));
 * });
 *
 * sender.send(1);
 * sender.done();
 * assertEquals(heard, ["next 1", "done"]);
 * assertEquals(subscription.status().isEnded(), true);
 * ```
 */
export function subscribe<T, R>(
	self: Receiver<T, R>,
	observer: (signal: Signal<T, R>) => void,
): Subscription<R> {
	const subscription = subscribeMini(self, (signal) => {
		observer(toMainSignal(signal));
	});
	return new Subscription<R>({
		lifetime: subscription.lifetime(),
		status: () => subscription.status(),
	});
}

/**
 * The main async edge's iterator: mini's {@linkcode MiniValues}, whose
 * `ended` is a main `Vow` of a main `Outcome`.
 *
 * @template T The type of the values
 * @template R The type of the end
 */
export interface Values<T, R> extends MiniValues<T, R> {
	/**
	 * The stream's end: resolves with its outcome when the stream ends. It
	 * stays pending if the loop breaks first and its subscription closes.
	 */
	readonly ended: Vow<Outcome<R>>;
}

/**
 * The async edge: iterates the receiver's values with `for await`, then
 * finishes when the stream ends. It subscribes when called, not when the
 * loop starts, and buffers values until they are read, without bound. The
 * end is `ended`, a main `Vow` of a main `Outcome`.
 *
 * - **A panic rejects the loop** with its payload, once the values before
 *   it are read, so a panic doesn't vanish when nobody reads `ended`.
 * - **An `Err` end** (`failFast`'s) finishes the loop, unless `rejectErr`
 *   is set: then it rejects with the error.
 * - **Breaking out of the loop** closes its subscription, unless
 *   `preventCancel` is set.
 *
 * `for await (const value of receiver)` is `receiver.values()` with the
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
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const numbers = receiver.values();
 * sender.send(1);
 * sender.done();
 *
 * const heard: number[] = [];
 * for await (const n of numbers) heard.push(n);
 * assertEquals(heard, [1]);
 * assertEquals((await numbers.ended.wait()).unwrap().isDone(), true);
 * ```
 */
export function values<T, R>(
	self: Receiver<T, R>,
	options?: ValuesOptions,
): Values<T, R> {
	const iterator = valuesMini(self, options);
	const main: Values<T, R> = {
		ended: Vow.fromMini(
			mapVow(iterator.ended, (outcome) => Outcome.fromMini(outcome)),
		),
		next: () => iterator.next(),
		return: () => iterator.return(),
		[Symbol.asyncIterator]: () => main,
	};
	return main;
}

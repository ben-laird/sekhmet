/**
 * The main edge: where a main receiver's signals leave nun. The kernel
 * builds mini signals, so the main `Receiver`'s `subscribe` is this
 * module's, which hands each observer a main `Signal` holding a main
 * `Outcome` of a main end ({@linkcode toMainSignal}).
 *
 * Hand-written: an end's type `R` is a type parameter, which a generated
 * main can't convert, and `stamp` returns a generic function, which a
 * generated main can't wrap. The main `Receiver` borrows `subscribe` and
 * `values` as its methods; the root exports the main `stamp`, `Values` and
 * `operator`.
 *
 * @module
 */

import type { Outcome } from "@sekhmet/panic/outcome";
import { Vow } from "@sekhmet/vow";
import { map as mapVow } from "@sekhmet/vow/mini";
import { type MainEnd, toMainOutcome } from "@/src/ending/main/convert.ts";
import { Receiver as MainReceiver } from "@/src/receiver/main/mod.ts";
import type { Receiver } from "@/src/receiver/mini/core.ts";
import {
	type Values as MiniValues,
	subscribe as subscribeMini,
	type ValuesOptions,
	values as valuesMini,
} from "@/src/receiver/mini/core.ts";
import {
	type Envelope,
	stamp as stampMini,
} from "@/src/receiver/mini/envelope.ts";
import {
	type OperatorStart as MiniOperatorStart,
	type OperatorSink,
	operator as operatorMini,
} from "@/src/receiver/mini/operator.ts";
import type { Scheduler } from "@/src/scheduler/scheduler.ts";
import { Signal } from "@/src/signal/main/mod.ts";
import type { Signal as MiniSignal } from "@/src/signal/mini/core.ts";
import { mapEnded } from "@/src/signal/mini/transform.ts";
import type { Subscription } from "@/src/subscription/subscription.ts";

/**
 * Converts a signal to main: the main `Signal`, its end's outcome the main
 * `Outcome` of the end converted by `toMainEnd`.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param signal The signal to convert
 * @returns The main signal
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { toMainSignal } from "@sekhmet/nun/receiver/edge";
 * import { Ended } from "@sekhmet/nun/signal/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(toMainSignal(Ended(Ok(Done()))).unwrapEnded().unwrap().isDone(), true);
 * ```
 */
export function toMainSignal<T, R>(
	signal: MiniSignal<T, R>,
): Signal<T, MainEnd<R>> {
	return Signal.fromMini(mapEnded(signal, toMainOutcome));
}

/**
 * Subscribes an observer: it hears every signal from now on, in order,
 * synchronously, until the stream's end reaches it or the subscription
 * closes. On a receiver whose stream already ended, it hears that end at
 * once. Each signal is a main `Signal`, whose end is a main `Outcome` of a
 * main `Ending` (or of the main `Result` `failFast` ends with).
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
 * @returns The subscription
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
	observer: (signal: Signal<T, MainEnd<R>>) => void,
): Subscription<R> {
	return subscribeMini(self, (signal) => {
		observer(toMainSignal(signal));
	});
}

/**
 * Makes a combinator that stamps each value with its position and the
 * scheduler's time, as a main `Receiver` of envelopes. Each receiver it is
 * applied to counts from 0 on its own. Chain it with `let`:
 * `receiver.let(stamp({ scheduler }))`. The combinator is generic: it
 * infers the payload and end types from the receiver it is applied to, so
 * `stamp` takes no type arguments.
 *
 * @param options The scheduler whose clock stamps the time
 * @returns The combinator
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, type Envelope, stamp, VirtualScheduler } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const scheduler = new VirtualScheduler();
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: Envelope<string>[] = [];
 * stamp({ scheduler })(receiver).subscribe((signal) => {
 * 	signal.inspect((value) => void heard.push(value));
 * });
 *
 * scheduler.schedule({ work: () => void sender.send("a"), delay: 5 });
 * scheduler.run();
 * assertEquals(heard, [{ seq: 0, time: 5, payload: "a" }]);
 * ```
 */
export function stamp(options: {
	readonly scheduler: Scheduler;
}): <P, R>(source: Receiver<P, R>) => MainReceiver<Envelope<P>, R> {
	const stampAll = stampMini(options);
	return <P, R>(source: Receiver<P, R>): MainReceiver<Envelope<P>, R> => {
		return MainReceiver.fromMini(stampAll(source));
	};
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
 * end is `ended`, a main `Vow` of a main `Outcome` of a main end.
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
): Values<T, MainEnd<R>> {
	const iterator = valuesMini(self, options);
	const main: Values<T, MainEnd<R>> = {
		ended: Vow.fromMini(mapVow(iterator.ended, toMainOutcome)),
		next: () => iterator.next(),
		return: () => iterator.return(),
		[Symbol.asyncIterator]: () => main,
	};
	return main;
}

/**
 * How a main operator hears its source: mini's `OperatorHandlers`,
 * whose observer hears main `Signal`s holding main ends.
 *
 * @template A The type of the source's values
 * @template Q The type of the source's end
 */
export interface OperatorHandlers<in A, in Q> {
	/** Hears each of the source's signals, an end included. */
	readonly observer: (signal: Signal<A, MainEnd<Q>>) => void;
	/** Runs when the output closes, before its subscribers hear the close. */
	readonly release?: () => void;
}

/**
 * How a main operator starts: it gets the output's sink and returns its
 * handlers.
 *
 * @template A The type of the source's values
 * @template Q The type of the source's end
 * @template T The type of the output's values
 * @template R The type of the output's end
 */
export type OperatorStart<A, Q, T, R> = (
	sink: OperatorSink<T, R>,
) => OperatorHandlers<A, Q>;

/**
 * A main operator that keeps its source's end type: mini's
 * `SameEndOperator`, whose observer hears main `Signal`s.
 *
 * @template A The type of the source's values
 * @template Q The type of the source's end
 * @template T The type of the output's values
 */
export interface SameEndOperator<A, Q, T> {
	/** The receiver it hears. */
	readonly source: Receiver<A, Q>;
	/** Gets the sink, and says how the source's signals feed it. */
	readonly start: OperatorStart<A, Q, T, Q>;
}

/**
 * A main operator whose end type differs from its source's: mini's
 * `NewEndOperator`, whose observer hears main `Signal`s.
 *
 * @template A The type of the source's values
 * @template Q The type of the source's end
 * @template T The type of the output's values
 * @template R The type of the output's end
 */
export interface NewEndOperator<A, Q, T, R> {
	/** The receiver it hears. */
	readonly source: Receiver<A, Q>;
	/** Gets the sink, and says how the source's signals feed it. */
	readonly start: OperatorStart<A, Q, T, R>;
	/**
	 * Carries the source's own ends into the output's end type, as
	 * `failFast`'s `Ok` does; closing the output delivers the source's
	 * close carried through it.
	 */
	readonly carry: (end: Q) => R;
}

/** Main's handlers, adapted to the mini operator's. */
function toMiniStart<A, Q, T, R>(
	start: OperatorStart<A, Q, T, R>,
): MiniOperatorStart<A, Q, T, R> {
	return (sink) => {
		const { observer, release } = start(sink);
		const heard = (signal: MiniSignal<A, Q>): void => {
			observer(toMainSignal(signal));
		};
		if (release === undefined) {
			return { observer: heard };
		}
		return { observer: heard, release };
	};
}

/**
 * Builds a combinator over a sink, as mini's {@linkcode operatorMini} does,
 * handing out main values: its observer hears main `Signal`s, and it
 * returns a main `Receiver`.
 *
 * @template A The type of the source's values
 * @template Q The type of the source's end
 * @template T The type of the output's values
 * @template R The type of the output's end
 * @param options The source, how it starts, and (for a new end type) how
 *   the source's ends carry into it
 * @returns The output receiver
 *
 * @example
 * ```ts
 * import { match } from "@sekhmet/enum/core/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, operator, type Receiver } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * // Sends each value twice; `start` only sends values, so they are typed here
 * const twice: Receiver<number> = operator({
 * 	source: receiver,
 * 	start: (sink) => {
 * 		return {
 * 			observer: (signal) => {
 * 				match(signal)({
 * 					Next: (n) => {
 * 						sink.send(n);
 * 						sink.send(n);
 * 					},
 * 					Ended: sink.end,
 * 				});
 * 			},
 * 		};
 * 	},
 * });
 * const heard: number[] = [];
 * twice.subscribe((signal) => signal.inspect((n) => void heard.push(n)));
 *
 * sender.send(1);
 * assertEquals(heard, [1, 1]);
 * ```
 */
export function operator<A, Q, T, R>(
	options: NewEndOperator<A, Q, T, R>,
): MainReceiver<T, R>;
/**
 * Builds a combinator over a sink that keeps its source's end type: closing
 * the output delivers the source's own close.
 *
 * @template A The type of the source's values
 * @template Q The type of the source's end, and the output's
 * @template T The type of the output's values
 * @param options The source, and how it starts
 * @returns The output receiver
 */
export function operator<A, Q, T>(
	options: SameEndOperator<A, Q, T>,
): MainReceiver<T, Q>;
export function operator<A, Q, T, R>(
	options: NewEndOperator<A, Q, T, R> | SameEndOperator<A, Q, T>,
): MainReceiver<T, R> | MainReceiver<T, Q> {
	if ("carry" in options) {
		const { source, start, carry } = options;
		return MainReceiver.fromMini(
			operatorMini({ source, start: toMiniStart(start), carry }),
		);
	}
	const { source, start } = options;
	return MainReceiver.fromMini(
		operatorMini({ source, start: toMiniStart(start) }),
	);
}

/**
 * `operator`: the one way to build a combinator that sends at its own
 * moments, over a sink downstream of a source.
 *
 * @module
 */

import { expectReady } from "@sekhmet/enum/poll/mini";
import {
	type Outcome,
	Panicked,
	isPanicked as threw,
	unwrapPanicked as thrown,
} from "@sekhmet/panic/outcome/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { poll } from "@sekhmet/vow/mini";
import { CLOSED, Nun, OBSERVE } from "@/src/kernel/nun.ts";
import { Ended, Next, type Signal } from "@/src/signal/mini/core.ts";
import type { Subscription } from "@/src/subscription/subscription.ts";
import { attach } from "./attach.ts";
import type { Receiver } from "./core.ts";
import { receiverOf } from "./node.ts";

/**
 * Where an operator sends: the downstream end of its output. It reaches
 * only the output, never the source.
 *
 * @template T The type of the output's values
 * @template R The type of the output's end
 */
export interface OperatorSink<in T, in R> {
	/**
	 * Delivers `Next(value)` to the output's subscribers; nothing once the
	 * output has ended.
	 */
	readonly send: (value: T) => void;
	/**
	 * Ends the output with `Ended(outcome)`, any outcome, a panic included,
	 * and stops it hearing the source.
	 */
	readonly end: (outcome: Outcome<R>) => void;
}

/**
 * What an operator's `start` returns: how it hears the source, and what
 * closing the output releases (timers, other subscriptions).
 *
 * @template A The type of the source's values
 * @template Q The type of the source's end
 */
export interface OperatorHandlers<in A, in Q> {
	/** Hears each of the source's signals, an end included. */
	readonly observer: (signal: Signal<A, Q>) => void;
	/** Runs when the output closes, before its subscribers hear the close. */
	readonly release?: () => void;
}

/**
 * How an operator starts: it gets the output's sink and returns its
 * handlers. It runs once, when the operator is applied.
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
 * An operator that keeps its source's end type.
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
 * An operator whose end type differs from its source's.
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
	 * `failFast`'s `Ok` does. Closing the output delivers the source's
	 * close carried through it, so the closer stays the one the view was
	 * built with.
	 */
	readonly carry: (end: Q) => R;
}

/**
 * Builds a combinator over a sink: the output hears `source` through the
 * handlers `start` returns, and sends only through the sink, when it likes
 * (a timer, another source, the source's end). The output runs under the
 * source's panic runtime, and closing it releases what `start` set up,
 * stops it hearing `source` and delivers the close; `source` itself is
 * untouched. If a handler throws, the panic is reported once, the output
 * stops hearing `source`, and its subscribers get `Ended(Panicked(payload))`.
 *
 * Every built-in combinator is one: `map`, `filter`, `failFast`,
 * `debounce` and `merge` (which subscribes to its other arms in `start`),
 * and `stamp` and `unwrap` through `map`.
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
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { match } from "@sekhmet/enum/core/mini";
 * import {
 * 	channel,
 * 	operator,
 * 	type Receiver,
 * 	subscribe,
 * } from "@sekhmet/nun/receiver/mini";
 * import { inspect } from "@sekhmet/nun/signal/mini";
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
 * subscribe(twice, (signal) => inspect(signal, (n) => void heard.push(n)));
 *
 * sender.send(1);
 * assertEquals(heard, [1, 1]);
 * ```
 */
export function operator<A, Q, T, R>(
	options: NewEndOperator<A, Q, T, R>,
): Receiver<T, R>;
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
): Receiver<T, Q>;
export function operator<A, Q, T, R>(
	options: NewEndOperator<A, Q, T, R> | SameEndOperator<A, Q, T>,
): Receiver<T, R> | Receiver<T, Q> {
	const closed = getStructParams(options.source)[CLOSED];
	if ("carry" in options) {
		const { source, start, carry } = options;
		return build({ source, start, closed: carry(closed) });
	}
	const { source, start } = options;
	return build({ source, start, closed });
}

/**
 * The output node of an operator, fed by an observer on `source`, and the
 * view over it, whose close delivers `closed`.
 */
function build<A, Q, T, R>({
	source,
	start,
	closed,
}: {
	readonly source: Receiver<A, Q>;
	readonly start: OperatorStart<A, Q, T, R>;
	readonly closed: R;
}): Receiver<T, R> {
	const params = getStructParams(source);
	const { panics } = params;
	const node = new Nun<T, R>({ panics });
	// `attach` can replay an end, and `start` can end the output, before it returns
	let attached = false;
	let stopped = false;
	const stop = (): void => {
		stopped = true;
		if (attached) upstream.close();
	};
	const { observer, release } = start({
		send: (value) => {
			node.deliver(Next(value));
		},
		end: (outcome) => {
			node.deliver(Ended(outcome));
			stop();
		},
	});
	const upstream: Subscription<Q> = attach<A, Q>({
		observe: params[OBSERVE],
		panics,
		observer: (signal) => {
			// An observer returns nothing, so its boundary settles before it returns
			const heard = expectReady(
				poll(panics.catchUnwind(() => observer(signal))),
				"a handler runs synchronously",
			);
			// A throwing handler is a bug: the operator stops, and says so downstream.
			if (threw(heard)) {
				node.deliver(Ended(Panicked<R>(thrown(heard))));
				stop();
			}
		},
	});
	attached = true;
	if (stopped) {
		upstream.close();
	}
	return receiverOf({
		node,
		panics,
		closed,
		release: () => {
			release?.();
			upstream.close();
		},
	});
}

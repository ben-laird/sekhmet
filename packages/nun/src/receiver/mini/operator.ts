/**
 * `operator`: the one way to build a combinator that sends at its own
 * moments, over a sink downstream of a source.
 *
 * @module
 */

import type { PanicBoundary } from "@sekhmet/panic/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import type { Ending } from "@/src/ending/mini/core.ts";
import type { Census } from "@/src/kernel/nun.ts";
import type { Presence } from "@/src/presence/mini/core.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { MINI_PRESENCE, presenceOf } from "./census.ts";
import type { Receiver } from "./core.ts";
import { operate } from "./operate.ts";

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
	 * output has ended or closed, as in `release`.
	 */
	readonly send: (value: T) => void;
	/**
	 * Ends the output with `Ended(outcome)`, any outcome, a panic included,
	 * stops it hearing the source, and runs the handlers' `release`.
	 */
	readonly end: (outcome: Outcome<R>) => void;
	/**
	 * How many observers the output has now: its subscriptions, and the
	 * operators reading it.
	 */
	readonly observers: () => number;
	/**
	 * Who's listening to the output, as a new presence stream (see
	 * `presence`): `Joined({ count })` and `Left({ count })`, the current
	 * count first. An operator that holds a timer or a buffer can pause on
	 * `Left({ count: 0 })` and resume on `Joined`. Close it in `release`.
	 */
	readonly presence: () => Receiver<Presence, Ending>;
}

/**
 * What an operator's `start` returns: how it hears the source, and what
 * the output's end or close releases (timers, other subscriptions).
 *
 * @template A The type of the source's values
 * @template Q The type of the source's end
 */
export interface OperatorHandlers<in A, in Q> {
	/** Hears each of the source's signals, an end included. */
	readonly observer: (signal: Signal<A, Q>) => void;
	/**
	 * Runs once, on the first of the output's end and its close: when the
	 * output ends (through the sink, or a handler's panic), or when it
	 * closes. Either way it runs after the output's subscribers have heard
	 * the end or the close, so the sink is inert by then: a `send` from
	 * `release` is dropped. It is cleanup only (cancel timers, close other
	 * subscriptions); flush what you hold in the observer's `Ended` arm.
	 */
	readonly release?: () => void;
}

/**
 * How an operator starts: it gets the output's sink and returns its
 * handlers. It runs once, when the operator is applied, after the output
 * hears the source, under the source's panic runtime.
 *
 * Subscribe last: if `start` throws, the output ends with `Panicked`, and
 * nothing it set up before the throw is released.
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
	 * built with. It runs once, when the operator is applied; a throw ends
	 * the output with `Panicked`, as a throwing `start` does.
	 */
	readonly carry: (end: Q) => R;
}

/**
 * Builds a combinator over a sink: the output hears `source` through the
 * handlers `start` returns, and sends only through the sink, when it likes
 * (a timer, another source, the source's end). An operator decides what
 * its output's ends mean: it ends the output through `sink.end`, and its
 * `carry` says what closing the output delivers.
 *
 * The output hears `source` before `start` runs, and holds what it hears
 * meanwhile (an end, if `source` already ended) until `start` returns.
 * It runs under the source's panic runtime. Its end or its close, the
 * first of them, once its subscribers have heard it, runs the handlers'
 * `release` and stops it hearing `source`; `source` itself is untouched. If `start`, `carry` or a handler
 * throws, the panic is reported once, the output stops hearing `source`,
 * and its subscribers get `Ended(Panicked(payload))`; a throw while the
 * operator is applied returns an output that has already ended.
 *
 * Every built-in combinator is one: `map`, `filter`, `distinct`,
 * `failFast`, `debounce` and `merge` (which subscribes to every arm in
 * `start`), and `stamp` and `unwrap` through `map`.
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
 * subscribe(twice, (signal) => {
 * 	match(signal)({
 * 		Next: (n) => void heard.push(n),
 * 		Ended: () => undefined,
 * 	});
 * });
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
	if ("carry" in options) {
		const { source, start, carry } = options;
		return operate({ source, start, carry, present: presentMini });
	}
	const { source, start } = options;
	return operate({
		source,
		start,
		carry: (end: Q) => end,
		present: presentMini,
	});
}

/** Mini's presence stream over the output's census. */
function presentMini({
	census,
	panics,
}: {
	readonly census: Census;
	readonly panics: PanicBoundary;
}): Receiver<Presence, Ending> {
	return presenceOf({ census, panics, forms: MINI_PRESENCE });
}

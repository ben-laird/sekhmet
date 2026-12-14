/**
 * `operator`: the one way to build a combinator that sends at its own
 * moments, over a sink downstream of a source.
 *
 * @module
 */

import type { Outcome } from "@sekhmet/panic/outcome/mini";
import type { Sealed, sealed } from "@sekhmet/primordials/seal";
import type { Held, SinkKernel } from "@/src/kernel/seal.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import type { Receiver } from "./core.ts";
import { miniSink, operate } from "./operate.ts";

/**
 * Where an operator sends: the downstream end of its output. It reaches
 * only the output, never the source. Who's listening to the output is
 * `audience(sink)`: an operator that holds a timer or a buffer can pause
 * on `Left({ count: 0 })` and resume on `Joined`.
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
	 * Ends the output on the operator's own terms, with `Ended(Ok(end))`,
	 * stops it hearing the source, and runs the handlers' `release`. An
	 * operator never ends itself `Panicked`: a throw in its code does that.
	 */
	readonly end: (end: R) => void;
	/**
	 * Ends the output with a source's end passed through unchanged,
	 * `Ended(outcome)`: `Ok` ends it with that value, and `Panicked` ends it
	 * panicked. Then, as `end` does, it stops the output hearing the source
	 * and runs the handlers' `release`.
	 */
	readonly forward: (outcome: Outcome<R>) => void;
	/**
	 * The sink's box, which only nun's own code opens: who's listening to
	 * the output, which mini's `audience` hands out, and the output's place
	 * in the event graph, which mini's `graphNode` and main's `meta.node()`
	 * turn into a handle (nun R32). A sink is frozen.
	 */
	readonly [sealed]: Sealed<Held<SinkKernel>>;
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
	/**
	 * What the output's node is called in the event graph, its handle's
	 * `label`, for devtools and tests; none by default.
	 */
	readonly label?: string | undefined;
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
	 * What the output's node is called in the event graph, its handle's
	 * `label`, for devtools and tests; none by default.
	 */
	readonly label?: string | undefined;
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
 * its output's ends mean: it ends the output on its own terms with
 * `sink.end(end)`, relays a source's end (a panic included) with
 * `sink.forward(outcome)`, and its `carry` says what closing the output
 * delivers.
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
 * Every built-in combinator is one: `map`, `filter`, `distinct`, `scan`,
 * `failFast`, `debounce`, `batch`, `merge` (which hears its first arm as its
 * source and subscribes to the others), `switchLatest` and `mergeAll`
 * (which hear the outer receiver and subscribe to its inner ones), and
 * `stamp` and `unwrap` through `map`.
 *
 * A combinator you build on it composes after one that changes the end
 * (such as `failFast`, whose end is a `Result`) only when it is generic in
 * its end type too. `<T>` alone fixes the end to `Ending`:
 *
 * ```ts ignore
 * function throttle<T, R>(source: Receiver<T, R>): Receiver<T, R>; // after failFast too
 * function throttle<T>(source: Receiver<T>): Receiver<T>; // an `Ending` end only
 * ```
 *
 * @template A The type of the source's values
 * @template Q The type of the source's end
 * @template T The type of the output's values
 * @template R The type of the output's end
 * @param options The source, how it starts, (for a new end type) how
 *   the source's ends carry into it, and an optional `label` for the
 *   output's node in the event graph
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
 * 					Ended: sink.forward,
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
 * @param options The source, how it starts, and an optional `label`
 * @returns The output receiver
 */
export function operator<A, Q, T>(
	options: SameEndOperator<A, Q, T>,
): Receiver<T, Q>;
export function operator<A, Q, T, R>(
	options: NewEndOperator<A, Q, T, R> | SameEndOperator<A, Q, T>,
): Receiver<T, R> | Receiver<T, Q> {
	if ("carry" in options) {
		const { source, start, carry, label } = options;
		return operate({
			source,
			start: publicStart(start),
			carry,
			sinkOf: miniSink,
			label,
		});
	}
	const { source, start, label } = options;
	return operate({
		source,
		start: publicStart(start),
		carry: (end: Q) => end,
		sinkOf: miniSink,
		label,
	});
}

/**
 * A user's `start`, keeping only the handlers `OperatorHandlers` names, so
 * nothing else on what it returns reaches `operate`.
 */
function publicStart<A, Q, T, R>(
	start: OperatorStart<A, Q, T, R>,
): OperatorStart<A, Q, T, R> {
	return (sink) => {
		const { observer, release } = start(sink);
		if (release === undefined) {
			return { observer };
		}
		return { observer, release };
	};
}

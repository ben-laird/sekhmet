/**
 * `operator`: the one way to build a combinator that sends at its own
 * moments, over a sink downstream of a source.
 *
 * @module
 */

import { map as mapOption, None, type Option } from "@sekhmet/enum/option/mini";
import { expectReady } from "@sekhmet/enum/poll/mini";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import {
	type Outcome,
	Panicked,
	isPanicked as threw,
	unwrapPanicked as thrown,
	unwrap as unwrapOutcome,
} from "@sekhmet/panic/outcome/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { poll } from "@sekhmet/vow/mini";
import { CLOSED, Nun, OBSERVE } from "@/src/kernel/nun.ts";
import { Ended, Next, type Signal } from "@/src/signal/mini/core.ts";
import type { Subscription } from "@/src/subscription/mini/subscription.ts";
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
	 * output has ended or closed, as in `release`.
	 */
	readonly send: (value: T) => void;
	/**
	 * Ends the output with `Ended(outcome)`, any outcome, a panic included,
	 * stops it hearing the source, and runs the handlers' `release`.
	 */
	readonly end: (outcome: Outcome<R>) => void;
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
	const params = getStructParams(options.source);
	if ("carry" in options) {
		const { source, start, carry } = options;
		const carried = guard({
			panics: params.panics,
			run: () => mapOption(params[CLOSED], carry),
		});
		if (threw(carried)) {
			return ended<T, R>({ panics: params.panics, payload: thrown(carried) });
		}
		return build({ source, start, closed: unwrapOutcome(carried) });
	}
	const { source, start } = options;
	return build({ source, start, closed: params[CLOSED] });
}

/** Runs `run` under the boundary, which reports a throw once. */
function guard<V>({
	panics,
	run,
}: {
	readonly panics: PanicBoundary;
	readonly run: () => V;
}): Outcome<V> {
	// `run` is synchronous, so its boundary settles before it returns
	return expectReady(
		poll(panics.catchUnwind(run)),
		"an operator's code runs synchronously",
	);
}

/** A receiver that ended as it was built, with `Ended(Panicked(payload))`. */
function ended<T, R>({
	panics,
	payload,
}: {
	readonly panics: PanicBoundary;
	readonly payload: unknown;
}): Receiver<T, R> {
	const node = new Nun<T, R>({ panics });
	node.deliver(Ended(Panicked<R>(payload)));
	return receiverOf({ node, panics, closed: None(), release: () => {} });
}

/**
 * The output node of an operator, fed by an observer on `source`, and the
 * view over it, whose close delivers `closed`.
 *
 * It hears `source` before `start` runs, so whatever `start` subscribes
 * to comes after it, and holds what it hears (an end `attach` replays)
 * until `start` returns. The handlers' `release` runs once, on the first
 * of the output's end and its close.
 */
function build<A, Q, T, R>({
	source,
	start,
	closed,
}: {
	readonly source: Receiver<A, Q>;
	readonly start: OperatorStart<A, Q, T, R>;
	readonly closed: Option<R>;
}): Receiver<T, R> {
	const params = getStructParams(source);
	const { panics } = params;
	const node = new Nun<T, R>({ panics });
	let handlers: OperatorHandlers<A, Q> | undefined;
	let early: Signal<A, Q>[] | undefined = [];
	let stopped = false;
	let released = false;
	const release = (): void => {
		if (released || handlers === undefined) return;
		released = true;
		handlers.release?.();
	};
	const stop = (): void => {
		stopped = true;
		upstream.close();
		release();
	};
	const fail = (payload: unknown): void => {
		node.deliver(Ended(Panicked<R>(payload)));
		stop();
	};
	const hear = (signal: Signal<A, Q>): void => {
		if (stopped || handlers === undefined) return;
		const { observer } = handlers;
		const heard = guard({ panics, run: () => observer(signal) });
		// A throwing handler is a bug: the operator stops, and says so downstream.
		if (threw(heard)) fail(thrown(heard));
	};
	// Nothing stops the output while `attach` runs: what it hears waits in `early`
	const upstream: Subscription<Q> = attach<A, Q>({
		observe: params[OBSERVE],
		panics,
		observer: (signal) => {
			if (early !== undefined) {
				early.push(signal);
				return;
			}
			hear(signal);
		},
	});
	const started = guard({
		panics,
		run: () => {
			return start({
				send: (value) => {
					node.deliver(Next(value));
				},
				end: (outcome) => {
					node.deliver(Ended(outcome));
					stop();
				},
			});
		},
	});
	if (threw(started)) {
		fail(thrown(started));
	} else {
		handlers = unwrapOutcome(started);
		if (stopped) release();
	}
	for (
		let signal = early.shift();
		signal !== undefined;
		signal = early.shift()
	) {
		hear(signal);
	}
	early = undefined;
	if (stopped) upstream.close();
	return receiverOf({
		node,
		panics,
		closed,
		release: () => {
			release();
			upstream.close();
		},
	});
}

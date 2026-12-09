/**
 * Internal: how an operator is applied, in either form. The package never
 * exports this module; mini's `operator` and main's are built on it, each
 * handing its sink a presence stream in its own form.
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
import { type Census, CLOSED, Nun, OBSERVE } from "@/src/kernel/nun.ts";
import { Ended, Next, type Signal } from "@/src/signal/mini/core.ts";
import type { Subscription } from "@/src/subscription/mini/subscription.ts";
import { attach } from "./attach.ts";
import type { Receiver } from "./core.ts";
import { receiverOf } from "./node.ts";
import type { OperatorHandlers } from "./operator.ts";

/**
 * An operator's sink, with its presence stream in either form: `S` is
 * mini's `Receiver<Presence, Ending>` or main's.
 *
 * @template T The type of the output's values
 * @template R The type of the output's end
 * @template S What `presence` hands out
 */
export interface FormSink<in T, in R, out S> {
	/** Delivers `Next(value)` to the output's subscribers. */
	readonly send: (value: T) => void;
	/** Ends the output with `Ended(outcome)`. */
	readonly end: (outcome: Outcome<R>) => void;
	/** How many observers the output has. */
	readonly observers: () => number;
	/** A new presence stream of the output. */
	readonly presence: () => S;
}

/**
 * The key of an internal operator's hook that runs once its output has
 * heard what `source` replayed while `start` ran. No public module exports
 * it, so only nun's own combinators (`merge`) reach it.
 */
export const STARTED: unique symbol = Symbol("nun.started");

/**
 * An operator's handlers as `operate` takes them: the public ones, and,
 * for nun's own combinators, a hook keyed by {@linkcode STARTED}.
 *
 * @template A The type of the source's values
 * @template Q The type of the source's end
 */
export interface OperateHandlers<in A, in Q> extends OperatorHandlers<A, Q> {
	/**
	 * Runs once the output has heard what `source` replayed while `start`
	 * ran, unless the output has stopped by then.
	 */
	readonly [STARTED]?: () => void;
}

/**
 * Applies an operator: the output hears `source` through the handlers
 * `start` returns, and closing it delivers `source`'s close carried
 * through `carry`. Its sink's `presence` is `present` over the output's
 * census.
 *
 * @param options The source, how it starts, how its ends carry, and how
 *   the sink's presence stream is built
 * @returns The output receiver
 */
export function operate<A, Q, T, R, S>({
	source,
	start,
	carry,
	present,
}: {
	readonly source: Receiver<A, Q>;
	readonly start: (sink: FormSink<T, R, S>) => OperateHandlers<A, Q>;
	readonly carry: (end: Q) => R;
	readonly present: (options: {
		readonly census: Census;
		readonly panics: PanicBoundary;
	}) => S;
}): Receiver<T, R> {
	const params = getStructParams(source);
	const carried = guard({
		panics: params.panics,
		run: () => mapOption(params[CLOSED], carry),
	});
	if (threw(carried)) {
		return ended<T, R>({ panics: params.panics, payload: thrown(carried) });
	}
	return build({ source, start, closed: unwrapOutcome(carried), present });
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
function build<A, Q, T, R, S>({
	source,
	start,
	closed,
	present,
}: {
	readonly source: Receiver<A, Q>;
	readonly start: (sink: FormSink<T, R, S>) => OperateHandlers<A, Q>;
	readonly closed: Option<R>;
	readonly present: (options: {
		readonly census: Census;
		readonly panics: PanicBoundary;
	}) => S;
}): Receiver<T, R> {
	const params = getStructParams(source);
	const { panics } = params;
	const node = new Nun<T, R>({ panics });
	let handlers: OperateHandlers<A, Q> | undefined;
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
				observers: () => node.observers(),
				presence: () => present({ census: node, panics }),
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
	if (stopped) {
		upstream.close();
	} else {
		const started = handlers?.[STARTED];
		if (started !== undefined) {
			const heard = guard({ panics, run: started });
			if (threw(heard)) fail(thrown(heard));
		}
	}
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

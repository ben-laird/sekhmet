/**
 * Internal: how an operator is applied, in either form. The package never
 * exports this module; mini's `operator` and main's are built on it, each
 * building its sink in its own form.
 *
 * @module
 */

import { map as mapOption, None, type Option } from "@sekhmet/enum/option/mini";
import { expectReady } from "@sekhmet/enum/poll/mini";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import {
	Ok,
	type Outcome,
	Panicked,
	isPanicked as threw,
	unwrapPanicked as thrown,
	unwrap as unwrapOutcome,
} from "@sekhmet/panic/outcome/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { poll } from "@sekhmet/vow/mini";
import {
	AUDIENCE,
	CLOSED,
	censusOf,
	type Feed,
	type NodeCensus,
	Nun,
	OBSERVE,
	PLACE,
	TRACER,
} from "@/src/kernel/nun.ts";
import { Ended, Next, type Signal } from "@/src/signal/mini/core.ts";
import type { Subscription } from "@/src/subscription/mini/subscription.ts";
import type { Tracer } from "@/src/trace/trace.ts";
import { attach } from "./attach.ts";
import type { Receiver } from "./core.ts";
import { miniAudience, receiverOf } from "./node.ts";
import type { OperatorHandlers, OperatorSink } from "./operator.ts";

/**
 * What an operator's sink is built from, in either form: how it sends and
 * ends, and the output's census, which its audience counts.
 *
 * @template T The type of the output's values
 * @template R The type of the output's end
 */
export interface SinkParts<in T, in R> {
	/** Delivers `Next(value)` to the output's subscribers. */
	readonly send: (value: T) => void;
	/** Ends the output with `Ended(Ok(end))`. */
	readonly end: (end: R) => void;
	/** Ends the output with `Ended(outcome)`, the outcome unchanged. */
	readonly forward: (outcome: Outcome<R>) => void;
	/** The output's headcount, and its place in the event graph. */
	readonly census: NodeCensus;
	/** The output node, which nun's own combinators `follow` other receivers into. */
	readonly into: Feed;
	/** The panic runtime the output's presence streams run under. */
	readonly panics: PanicBoundary;
}

/**
 * Mini's sink over its parts: `send`, `end`, `forward`, its mini audience,
 * built once, under the key mini's `audience` reads, and its way to the
 * output's place, under the key mini's `graphNode` reads.
 *
 * @param parts What the sink is built from
 * @returns The mini sink
 */
export function miniSink<T, R>({
	send,
	end,
	forward,
	census,
	panics,
}: SinkParts<T, R>): OperatorSink<T, R> {
	return {
		send,
		end,
		forward,
		[AUDIENCE]: miniAudience({ census, panics }),
		[PLACE]: census.place,
	};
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
 * through `carry`. Its sink is `sinkOf` over the output's parts.
 *
 * @param options The source, how it starts, how its ends carry, how the
 *   sink is built, and what the output's node is called
 * @returns The output receiver
 */
export function operate<A, Q, T, R, S>({
	source,
	start,
	carry,
	sinkOf,
	label,
}: {
	readonly source: Receiver<A, Q>;
	readonly start: (sink: S) => OperateHandlers<A, Q>;
	readonly carry: (end: Q) => R;
	readonly sinkOf: (parts: SinkParts<T, R>) => S;
	readonly label?: string | undefined;
}): Receiver<T, R> {
	const params = getStructParams(source);
	const carried = guard({
		panics: params.panics,
		run: () => mapOption(params[CLOSED], carry),
	});
	if (threw(carried)) {
		return ended<T, R>({
			panics: params.panics,
			payload: thrown(carried),
			label,
			tracer: params[TRACER],
		});
	}
	return build({
		source,
		start,
		closed: unwrapOutcome(carried),
		sinkOf,
		label,
	});
}

/**
 * What nun's own combinators that follow other receivers (`merge`,
 * `switchLatest`, `mergeAll`) are handed in `start`: the sink, and the
 * output node they follow those receivers into.
 *
 * @template T The type of the output's values
 * @template R The type of the output's end
 */
export interface Following<in T, in R> {
	/** The output's sink. */
	readonly sink: OperatorSink<T, R>;
	/** The output node, so each followed receiver lists it as an `Operator`. */
	readonly into: Feed;
}

/**
 * The sink of an operator that follows other receivers, with the node it
 * follows them into: the `sinkOf` of `merge` and the flattens.
 *
 * @param parts What the sink is built from
 * @returns The mini sink, and the output node
 */
export function following<T, R>(parts: SinkParts<T, R>): Following<T, R> {
	return { sink: miniSink(parts), into: parts.into };
}

/**
 * Subscribes `observer` to `source` for nun's own combinators, recording
 * the link to the node it feeds, so the graph lists the edge as an
 * `Operator` reading `source`, not as an anonymous `Subscriber`. Otherwise
 * it is `subscribe`.
 *
 * @param options The receiver to follow, the node the observer feeds, and
 *   the observer
 * @returns The subscription
 */
export function follow<T, R>({
	source,
	into,
	observer,
}: {
	readonly source: Receiver<T, R>;
	readonly into: Feed;
	readonly observer: (signal: Signal<T, R>) => void;
}): Subscription<R> {
	const params = getStructParams(source);
	return attach({
		observe: params[OBSERVE],
		panics: params.panics,
		into,
		observer,
	});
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
	label,
	tracer,
}: {
	readonly panics: PanicBoundary;
	readonly payload: unknown;
	readonly label: string | undefined;
	readonly tracer: Tracer | undefined;
}): Receiver<T, R> {
	const node = new Nun<T, R>({ panics, label, tracer });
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
	sinkOf,
	label,
}: {
	readonly source: Receiver<A, Q>;
	readonly start: (sink: S) => OperateHandlers<A, Q>;
	readonly closed: Option<R>;
	readonly sinkOf: (parts: SinkParts<T, R>) => S;
	readonly label: string | undefined;
}): Receiver<T, R> {
	const params = getStructParams(source);
	const { panics } = params;
	// Traced by the source's tracer, as it runs under the source's panics
	const node = new Nun<T, R>({ panics, label, tracer: params[TRACER] });
	const census = censusOf(node);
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
		into: node.feed(),
		observer: (signal) => {
			if (early !== undefined) {
				early.push(signal);
				return;
			}
			hear(signal);
		},
	});
	const forward = (outcome: Outcome<R>): void => {
		node.deliver(Ended(outcome));
		stop();
	};
	const started = guard({
		panics,
		run: () => {
			const sink = sinkOf({
				send: (value) => {
					node.deliver(Next(value));
				},
				end: (end) => {
					forward(Ok(end));
				},
				forward,
				census,
				into: node.feed(),
				panics,
			});
			return start(sink);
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

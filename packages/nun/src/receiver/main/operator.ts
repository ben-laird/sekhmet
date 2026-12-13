/**
 * Main's `operator`: the one way to build a combinator, handing out main
 * values. Its observer hears main `Signal`s, and it returns a main
 * `Receiver`.
 *
 * @module
 */

import { sealed } from "@sekhmet/primordials/seal";
import { mainNodeOf } from "@/src/graph/main/handle.ts";
import { pendingSink } from "@/src/kernel/seal.ts";
import type { Receiver } from "@/src/receiver/mini/core.ts";
import {
	operate,
	type SinkParts,
	sinkKernel,
} from "@/src/receiver/mini/operate.ts";
import type {
	OperatorHandlers as MiniOperatorHandlers,
	OperatorSink as MiniOperatorSink,
} from "@/src/receiver/mini/operator.ts";
import type { NodeMeta } from "@/src/sender/main/mod.ts";
import type { Signal } from "@/src/signal/main/mod.ts";
import type { Signal as MiniSignal } from "@/src/signal/mini/core.ts";
import { toMainSignal } from "./core.ts";
import { mainAudience } from "./forms.ts";
import { Receiver as MainReceiver } from "./receiver.ts";

/**
 * Where a main operator sends: mini's `OperatorSink`, with a `meta`.
 *
 * @template T The type of the output's values
 * @template R The type of the output's end
 */
export interface OperatorSink<in T, in R> extends MiniOperatorSink<T, R> {
	/**
	 * What you read about the output: `audience()`, who's listening to it,
	 * whose presence stream is a main receiver of main `Presence`s. An
	 * operator that holds a timer or a buffer can pause on
	 * `Left({ count: 0 })` and resume on `Joined`; close the stream in
	 * `release`.
	 */
	readonly meta: NodeMeta;
}

/**
 * How a main operator hears its source: mini's `OperatorHandlers`,
 * whose observer hears main `Signal`s.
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
	/**
	 * What the output's node is called in the event graph, its handle's
	 * `label`, for devtools and tests; none by default.
	 */
	readonly label?: string | undefined;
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
	 * What the output's node is called in the event graph, its handle's
	 * `label`, for devtools and tests; none by default.
	 */
	readonly label?: string | undefined;
	/**
	 * Carries the source's own ends into the output's end type, as
	 * `failFast`'s `Ok` does; closing the output delivers the source's
	 * close carried through it. It runs once, when the operator is applied;
	 * a throw ends the output with `Panicked`.
	 */
	readonly carry: (end: Q) => R;
}

/** Main's handlers, adapted to the mini operator's. */
function toMiniStart<A, Q, T, R>(
	start: OperatorStart<A, Q, T, R>,
): (sink: OperatorSink<T, R>) => MiniOperatorHandlers<A, Q> {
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
 * Builds a combinator over a sink, as mini's `operator` does,
 * handing out main values: its observer hears main `Signal`s, and it
 * returns a main `Receiver`. An operator decides what its output's ends
 * mean: `sink.end(end)` ends it on the operator's own terms,
 * `sink.forward(outcome)` relays a source's end, a panic included, and
 * `carry` says what closing it delivers. The output hears the source before
 * `start` runs, so `start` should subscribe last: a throwing `start` or
 * `carry` is reported once, and the output has already ended with
 * `Panicked`.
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
 * 					Ended: sink.forward,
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
 * @param options The source, how it starts, and an optional `label`
 * @returns The output receiver
 */
export function operator<A, Q, T>(
	options: SameEndOperator<A, Q, T>,
): MainReceiver<T, Q>;
export function operator<A, Q, T, R>(
	options: NewEndOperator<A, Q, T, R> | SameEndOperator<A, Q, T>,
): MainReceiver<T, R> | MainReceiver<T, Q> {
	if ("carry" in options) {
		const { source, start, carry, label } = options;
		return MainReceiver.fromMini(
			operate({
				source,
				start: toMiniStart(start),
				carry,
				sinkOf: mainSink,
				label,
			}),
		);
	}
	const { source, start, label } = options;
	return MainReceiver.fromMini(
		operate({
			source,
			start: toMiniStart(start),
			carry: (end: Q) => end,
			sinkOf: mainSink,
			label,
		}),
	);
}

/**
 * Main's sink over its parts: mini's, and a `meta` whose main audience is
 * built once.
 */
function mainSink<T, R>(parts: SinkParts<T, R>): OperatorSink<T, R> {
	const audience = mainAudience({
		census: parts.census,
		panics: parts.panics,
	});
	const { box, bind } = pendingSink(sinkKernel(parts));
	const sink: OperatorSink<T, R> = Object.freeze({
		send: parts.send,
		end: parts.end,
		forward: parts.forward,
		meta: Object.freeze({
			audience: () => audience,
			node: () => mainNodeOf(parts.census.place()),
		}),
		[sealed]: box,
	});
	bind(sink);
	return sink;
}

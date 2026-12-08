/**
 * Internal: how a combinator builds a receiver over a node it holds. The
 * package never exports this module; combinator code holds nodes, and
 * application code holds only views.
 *
 * @module
 */

import { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { Nun, type Observer } from "@/src/kernel/nun.ts";
import { Closed, type Closer, Panicked } from "@/src/signal/mini/core.ts";
import { attach } from "./attach.ts";
import { Receiver } from "./core.ts";

/**
 * Builds the read view of a node. Closing the receiver runs `release`
 * first (stop hearing sources, cancel timers), then delivers
 * `Closed({ by })` to the node, with the closer as `by`.
 *
 * @param options The node, the panic runtime, and what closing releases
 * @returns The receiver
 */
export function receiverOf<T, E>({
	node,
	panics,
	release,
}: {
	readonly node: Nun<T, E>;
	readonly panics: PanicBoundary;
	readonly release: () => void;
}): Receiver<T, E> {
	const lifetime = new Lifetime<undefined, Closer>({
		value: undefined,
		panics,
		disposeCause: "receiver",
	});
	lifetime.defer((by) => {
		node.deliver(Closed({ by }));
	});
	lifetime.defer(() => {
		release();
	});
	return new Receiver<T, E>({
		observe: (observer) => node.observe(observer),
		lifetime,
		panics,
	});
}

/**
 * Builds a one-in, one-out combinator: a new node fed by an observer on
 * `source`. `step` gets the node and returns that observer, and what else
 * closing the output releases. Closing the output stops it hearing
 * `source`; `source` itself is untouched. If the observer throws (a
 * mapping or predicate panicked), the panic is reported once, the output
 * stops hearing `source`, and its subscribers get `Panicked(payload)`.
 *
 * @param options The source, and how each of its signals feeds the node
 * @returns The output receiver
 */
export function lift<A, B, E, F = E>({
	source,
	step,
}: {
	readonly source: Receiver<A, E>;
	readonly step: (node: Nun<B, F>) => {
		readonly observer: Observer<A, E>;
		readonly release?: () => void;
	};
}): Receiver<B, F> {
	const { panics } = getStructParams(source);
	const node = new Nun<B, F>({ panics });
	const { observer, release } = step(node);
	const { observe } = getStructParams(source);
	// A throwing step is a bug: the combinator stops, and says so downstream.
	const upstream = attach({
		observe,
		observer,
		panics,
		onPanic: (payload) => {
			node.deliver(Panicked(payload));
		},
	});
	return receiverOf({
		node,
		panics,
		release: () => {
			release?.();
			upstream.close();
		},
	});
}

/**
 * Internal: how a combinator builds a receiver over a node it holds. The
 * package never exports this module; combinator code holds nodes, and
 * application code holds only views.
 *
 * @module
 */

import { Lifetime, type LifetimePanics } from "@sekhmet/lifetime";
import { getStructParams } from "@sekhmet/primordials/struct";
import { Nun, type Observer } from "@/src/kernel/nun.ts";
import { Closed, type Closer } from "@/src/signal/mini/core.ts";
import { Receiver, subscribe } from "./core.ts";

/**
 * Builds the read view of a node. Closing the receiver runs `release`
 * first (stop hearing sources, cancel timers), then delivers
 * `Closed({ by })` to the node, with the closer as `by`.
 *
 * @param options The node, the panic runtime, and what closing releases
 * @returns The receiver
 */
export function receiverOf<T>({
	node,
	panics,
	release,
}: {
	readonly node: Nun<T>;
	readonly panics: LifetimePanics;
	readonly release: () => void;
}): Receiver<T> {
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
	return new Receiver<T>({
		observe: (observer) => node.observe(observer),
		lifetime,
		panics,
	});
}

/**
 * Builds a one-in, one-out combinator: a new node fed by an observer on
 * `source`. `step` gets the node and returns that observer, and what else
 * closing the output releases. Closing the output stops it hearing
 * `source`; `source` itself is untouched.
 *
 * @param options The source, and how each of its signals feeds the node
 * @returns The output receiver
 */
export function lift<A, B>({
	source,
	step,
}: {
	readonly source: Receiver<A>;
	readonly step: (node: Nun<B>) => {
		readonly observer: Observer<A>;
		readonly release?: () => void;
	};
}): Receiver<B> {
	const { panics } = getStructParams(source);
	const node = new Nun<B>(panics.catchUnwind);
	const { observer, release } = step(node);
	const upstream = subscribe(source, observer);
	return receiverOf({
		node,
		panics,
		release: () => {
			release?.();
			upstream.close();
		},
	});
}

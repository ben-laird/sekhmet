/**
 * Internal: how a combinator builds a receiver over a node it holds. The
 * package never exports this module; combinator code holds nodes, and
 * application code holds only views.
 *
 * @module
 */

import { expectReady } from "@sekhmet/enum/poll/mini";
import { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import {
	Ok,
	Panicked,
	isPanicked as threw,
	unwrapPanicked as thrown,
} from "@sekhmet/panic/outcome/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { poll } from "@sekhmet/vow/mini";
import { Nun, type Observer } from "@/src/kernel/nun.ts";
import { Ended } from "@/src/signal/mini/core.ts";
import type { Subscription } from "@/src/subscription/subscription.ts";
import { attach } from "./attach.ts";
import { Receiver } from "./core.ts";

/**
 * Builds the read view of a node. Closing the receiver, however its
 * lifetime ends, runs `release` first (stop hearing sources, cancel
 * timers), then delivers `Ended(Ok(closed))` to the node.
 *
 * @param options The node, the panic runtime, what closing releases, and
 *   the end it delivers
 * @returns The receiver
 */
export function receiverOf<T, R>({
	node,
	panics,
	release,
	closed,
}: {
	readonly node: Nun<T, R>;
	readonly panics: PanicBoundary;
	readonly release: () => void;
	readonly closed: R;
}): Receiver<T, R> {
	const lifetime = new Lifetime<undefined, undefined>({
		value: undefined,
		panics,
		disposeCause: undefined,
	});
	lifetime.defer(() => {
		node.deliver(Ended(Ok(closed)));
	});
	lifetime.defer(() => {
		release();
	});
	return new Receiver<T, R>({
		observe: (observer) => node.observe(observer),
		lifetime,
		panics,
		closed,
	});
}

/**
 * Builds a one-in, one-out combinator: a new node fed by an observer on
 * `source`. `step` gets the node, and `stop`, which stops the output
 * hearing `source` (for a step that ends the output itself); it returns
 * that observer, and what else closing the output releases. Closing the output stops it hearing
 * `source`; `source` itself is untouched. If the observer throws (a
 * mapping or predicate panicked), the panic is reported once, the output
 * stops hearing `source`, and its subscribers get `Ended(Panicked(payload))`.
 *
 * @param options The source, how each of its signals feeds the node, and
 *   the end closing the output delivers
 * @returns The output receiver
 */
export function lift<A, B, R, S = R>({
	source,
	step,
	closed,
}: {
	readonly source: Receiver<A, R>;
	readonly step: (options: {
		readonly node: Nun<B, S>;
		readonly stop: () => void;
	}) => {
		readonly observer: Observer<A, R>;
		readonly release?: () => void;
	};
	/** The end closing the output delivers (a same-end combinator passes the source's). */
	readonly closed: S;
}): Receiver<B, S> {
	const { observe, panics } = getStructParams(source);
	const node = new Nun<B, S>({ panics });
	// `attach` can replay an end, and a step can stop, before it returns
	let attached = false;
	let stopped = false;
	const stop = (): void => {
		stopped = true;
		if (attached) upstream.close();
	};
	const { observer, release } = step({ node, stop });
	const upstream: Subscription<R> = attach<A, R>({
		observe,
		panics,
		observer: (signal) => {
			// An observer returns nothing, so its boundary settles before it returns
			const heard = expectReady(
				poll(panics.catchUnwind(() => observer(signal))),
				"a step runs synchronously",
			);
			// A throwing step is a bug: the combinator stops, and says so downstream.
			if (threw(heard)) {
				node.deliver(Ended(Panicked<S>(thrown(heard))));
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

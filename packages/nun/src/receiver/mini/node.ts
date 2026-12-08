/**
 * Internal: how a combinator builds a receiver over a node it holds. The
 * package never exports this module; combinator code holds nodes, and
 * application code holds only views.
 *
 * @module
 */

import { isSome, type Option, unwrap } from "@sekhmet/enum/option/mini";
import { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Ok } from "@sekhmet/panic/outcome/mini";
import { CLOSED, type Nun, OBSERVE } from "@/src/kernel/nun.ts";
import { Ended } from "@/src/signal/mini/core.ts";
import { Receiver } from "./core.ts";

/**
 * Builds the read view of a node. Closing the receiver, however its
 * lifetime ends, runs `release` first (stop hearing sources, cancel
 * timers), then delivers `Ended(Ok(closed))` to the node, if it has a `closed`.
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
	readonly closed: Option<R>;
}): Receiver<T, R> {
	const lifetime = new Lifetime<undefined, undefined>({
		value: undefined,
		panics,
		disposeCause: undefined,
	});
	lifetime.defer(() => {
		if (isSome(closed)) node.deliver(Ended(Ok(unwrap(closed))));
	});
	lifetime.defer(() => {
		release();
	});
	return new Receiver<T, R>({
		[OBSERVE]: (observer) => node.observe(observer),
		lifetime,
		panics,
		[CLOSED]: closed,
	});
}

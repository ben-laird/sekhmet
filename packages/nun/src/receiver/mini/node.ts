/**
 * Internal: how a combinator builds a receiver over a node it holds. The
 * package never exports this module; combinator code holds nodes, and
 * application code holds only views.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { isSome, type Option, Some, unwrap } from "@sekhmet/enum/option/mini";
import {
	Ok as Accepted,
	Err,
	isErr,
	type Result,
	unwrapErr,
} from "@sekhmet/enum/result/mini";
import { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Ok, type Outcome } from "@sekhmet/panic/outcome/mini";
import type { Closing, Ending } from "@/src/ending/mini/core.ts";
import { CENSUS, CLOSED, Nun, OBSERVE } from "@/src/kernel/nun.ts";
import { Ended, type Signal } from "@/src/signal/mini/core.ts";
import { Receiver } from "./core.ts";

/**
 * Builds the read view of a node. Closing the receiver, however its
 * lifetime ends, delivers `Ended(Ok(closed))` to the node first, if it has
 * a `closed`, as the lifetime starts ending (its `ending` signal), so no
 * cleanup on its lifetime runs before the close. Then the teardown runs:
 * the cleanups deferred on it, and last `release` (stop hearing sources,
 * cancel timers), which finds the node ended and its sink inert.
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
	lifetime.ending.whenDispatched(() => {
		if (isSome(closed)) node.deliver(Ended(Ok(unwrap(closed))));
	});
	// Registered first, so it runs last, after every cleanup deferred later
	lifetime.defer(() => {
		release();
	});
	return new Receiver<T, R>({
		[OBSERVE]: (observer) => node.observe(observer),
		[CENSUS]: {
			observers: () => node.observers(),
			watch: (watcher) => node.watch(watcher),
		},
		lifetime,
		panics,
		[CLOSED]: closed,
	});
}

/**
 * Internal: a new node, handed out as a way to deliver into it and its
 * read view. Each `channel` builds its own form of `Sender` over `deliver`,
 * and its ends in its own form: `closed`, the receiver's close, is mini's
 * `Closed({ by: "receiver" })` for mini's `channel`, main's for main's.
 *
 * @param options The panic runtime, and the end the receiver's close
 *   delivers
 * @returns How to deliver into the node, and its receiver
 */
export function open<T, R extends Ending>({
	panics,
	closed,
}: {
	readonly panics: PanicBoundary;
	readonly closed: R;
}): {
	readonly deliver: (signal: Signal<T, R>) => Result<void, Closing>;
	readonly receiver: Receiver<T, R>;
} {
	const node = new Nun<T, R>({ panics });
	return {
		deliver: (signal) => {
			const delivered = node.deliver(signal);
			if (isErr(delivered)) {
				return Err(refusal(unwrapErr(delivered)));
			}
			return Accepted(undefined);
		},
		receiver: receiverOf({
			node,
			panics,
			closed: Some(closed),
			release: () => {},
		}),
	};
}

/** Who already ended the stream, read from its end. */
function refusal(end: Outcome<Ending>): Closing {
	const sender: Closing = { by: "sender" };
	return match(end)({
		Ok: (ending) => {
			return match(ending)({
				Done: () => sender,
				Closed: (closing) => closing,
			});
		},
		Panicked: () => sender,
	});
}

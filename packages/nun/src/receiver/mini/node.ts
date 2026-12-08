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
	unwrapErr,
} from "@sekhmet/enum/result/mini";
import { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import {
	map as mapOutcome,
	Ok,
	type Outcome,
} from "@sekhmet/panic/outcome/mini";
import { Closed, type Closing, type Ending } from "@/src/ending/mini/core.ts";
import { CLOSED, Nun, OBSERVE } from "@/src/kernel/nun.ts";
import { Sender } from "@/src/sender/sender.ts";
import { Ended } from "@/src/signal/mini/core.ts";
import { mapEnded } from "@/src/signal/mini/transform.ts";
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

/**
 * Internal: a new node and its two views, the node's ends spelled by
 * `endOf`: the mini `Ending` for mini's `channel`, the main one for main's.
 * The sender builds mini endings; `endOf` converts each before the node
 * holds it, and the receiver's close is `endOf` of `Closed({ by: "receiver" })`.
 *
 * @param options The panic runtime, and how a mini ending is spelled
 * @returns The sender and the receiver
 */
export function open<T, R extends Ending>({
	panics,
	endOf,
}: {
	readonly panics: PanicBoundary;
	readonly endOf: (ending: Ending) => R;
}): { readonly sender: Sender<T>; readonly receiver: Receiver<T, R> } {
	const node = new Nun<T, R>({ panics });
	return {
		sender: new Sender<T>({
			deliver: (signal) => {
				const delivered = node.deliver(
					mapEnded(signal, (outcome) => mapOutcome(outcome, endOf)),
				);
				if (isErr(delivered)) {
					return Err(refusal(unwrapErr(delivered)));
				}
				return Accepted(undefined);
			},
			panics,
		}),
		receiver: receiverOf({
			node,
			panics,
			closed: Some(endOf(Closed({ by: "receiver" }))),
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

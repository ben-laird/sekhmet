/**
 * Internal: how a combinator builds a receiver over a node it holds, and
 * how a node's census becomes an audience and a presence stream, in either
 * form. The package never exports this module; combinator code holds
 * nodes, and application code holds only views.
 *
 * @module
 */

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
import { Ok, resume } from "@sekhmet/panic/outcome/mini";
import { Closed, Done, type Ending } from "@/src/ending/mini/core.ts";
import { type Census, censusOf, Nun } from "@/src/kernel/nun.ts";
import { frozen, receiverParams } from "@/src/kernel/seal.ts";
import {
	type Headcount,
	Joined,
	Left,
	type Presence,
} from "@/src/presence/mini/core.ts";
import type { Audience } from "@/src/sender/mini/sender.ts";
import { Ended, Next, type Signal } from "@/src/signal/mini/core.ts";
import type { Tracer } from "@/src/trace/trace.ts";
import { Receiver } from "./core.ts";

/**
 * Builds the read view of a node, its intrinsics sealed in its params. Closing the receiver, however its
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
	const lifetime = new Lifetime({ value: undefined, panics });
	lifetime.ending.whenDispatched(() => {
		if (isSome(closed)) node.deliver(Ended(Ok(unwrap(closed))));
	});
	// Registered first, so it runs last, after every cleanup deferred later
	lifetime.defer(() => {
		release();
	});
	const census = censusOf(node);
	return frozen(
		new Receiver<T, R>(
			receiverParams({
				observe: (link) => node.observeLink(link),
				census,
				audience: miniAudience({ census, panics }),
				lifetime,
				panics,
				closed,
				tracer: node.tracer(),
			}),
		),
	);
}

/**
 * How a presence stream spells its values and ends: mini's `Presence` and
 * `Ending`, or main's.
 *
 * @template P The presence type
 * @template E The end type
 */
export interface PresenceForms<P, E> {
	/** An observer attached. */
	readonly joined: (headcount: Headcount) => P;
	/** An observer detached. */
	readonly left: (headcount: Headcount) => P;
	/** The stream's end, once its node has ended: `Done()`. */
	readonly done: () => E;
	/** What closing the presence receiver delivers: `Closed({ by: "receiver" })`. */
	readonly closed: () => E;
}

/** Mini's forms: what a mini audience hands out. */
export const MINI_PRESENCE: PresenceForms<Presence, Ending> = {
	joined: Joined,
	left: Left,
	done: Done,
	closed: () => Closed({ by: "receiver" }),
};

/**
 * A new presence stream over `census`: a receiver of its own, over a
 * replaying node, so each subscriber first hears the current count, as
 * the event that would have left it there (`Left({ count: 0 })` for
 * nobody, otherwise `Joined({ count })`), then every change. It ends with
 * `Done()` once the counted node has ended and its last observer has
 * gone; closing it stops it hearing the census, and nothing else.
 *
 * @param options The census, the panic runtime, and the forms it spells
 *   its values and ends in
 * @returns The presence receiver
 */
export function presenceOf<P, E>({
	census,
	panics,
	forms,
}: {
	readonly census: Census;
	readonly panics: PanicBoundary;
	readonly forms: PresenceForms<P, E>;
}): Receiver<P, E> {
	const count = census.observers();
	const current = count > 0 ? forms.joined({ count }) : forms.left({ count });
	const node = new Nun<P, E>({ panics, latest: { value: current } });
	const unwatch = census.watch({
		joined: (count) => void node.deliver(Next(forms.joined({ count }))),
		left: (count) => void node.deliver(Next(forms.left({ count }))),
		finished: () => void node.deliver(Ended(Ok(forms.done()))),
	});
	return receiverOf({
		node,
		panics,
		closed: Some(forms.closed()),
		release: unwatch,
	});
}

/**
 * The mini audience over a census: its count now, and a new mini presence
 * stream of it on each call. Build it once per view.
 *
 * @param options The census, and the panic runtime its streams run under
 * @returns The mini audience
 */
export function miniAudience({
	census,
	panics,
}: {
	readonly census: Census;
	readonly panics: PanicBoundary;
}): Audience {
	return Object.freeze({
		observers: () => census.observers(),
		presence: () => presenceOf({ census, panics, forms: MINI_PRESENCE }),
	});
}

/**
 * Internal: a new node, handed out as a way to deliver into it and its
 * read view. Its `deliver` refuses a signal after the end with how the
 * stream ended: `Done`, or `Closed({ by })`, the same `Ending` a
 * subscriber heard. Each `channel` builds its own form of `Sender` over `deliver`,
 * and its ends in its own form: `closed`, the receiver's close, is mini's
 * `Closed({ by: "receiver" })` for mini's `channel`, main's for main's.
 *
 * @param options The panic runtime, the end the receiver's close
 *   delivers, what the node is called in the event graph, and the tracer
 *   it reports to, if any
 * @returns How to deliver into the node, and its receiver
 */
export function open<T, R extends Ending>({
	panics,
	closed,
	label,
	tracer,
}: {
	readonly panics: PanicBoundary;
	readonly closed: R;
	readonly label?: string | undefined;
	readonly tracer?: Tracer | undefined;
}): {
	readonly deliver: (signal: Signal<T, R>) => Result<void, R>;
	readonly receiver: Receiver<T, R>;
} {
	const node = new Nun<T, R>({ panics, label, tracer });
	return {
		deliver: (signal) => {
			const delivered = node.deliver(signal);
			if (isErr(delivered)) {
				// A channel's views end it only `Ok`; a `Panicked` end is a bug, resumed
				return Err(resume(unwrapErr(delivered)));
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

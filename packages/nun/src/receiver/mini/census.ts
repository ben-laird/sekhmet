/**
 * Internal: how a node's census becomes a presence stream, in either form.
 * The package never exports this module; `presence` on a receiver and
 * an operator's sink is built on it, and a channel's sender forwards its
 * receiver's.
 *
 * @module
 */

import { Some } from "@sekhmet/enum/option/mini";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Ok } from "@sekhmet/panic/outcome/mini";
import { Closed, Done, type Ending } from "@/src/ending/mini/core.ts";
import { type Census, Nun } from "@/src/kernel/nun.ts";
import {
	type Headcount,
	Joined,
	Left,
	type Presence,
} from "@/src/presence/mini/core.ts";
import { Ended, Next } from "@/src/signal/mini/core.ts";
import type { Receiver } from "./core.ts";
import { receiverOf } from "./node.ts";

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

/** Mini's forms: what mini's `presence`, `Sender` and operator sink hand out. */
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
 * Mini's presence stream over an operator's output: what mini's
 * `operator` hands its sink.
 *
 * @param options The output's census, and the panic runtime
 * @returns The presence receiver
 */
export function presentMini({
	census,
	panics,
}: {
	readonly census: Census;
	readonly panics: PanicBoundary;
}): Receiver<Presence, Ending> {
	return presenceOf({ census, panics, forms: MINI_PRESENCE });
}

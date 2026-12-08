/**
 * {@linkcode Writer}: the capability to move a machine, handed out once
 * when the machine is made, as `vowWithResolver` hands out a vow's
 * resolver. A machine itself can only be read.
 *
 * @module
 */

import type { Result } from "@sekhmet/enum/result";
import type { Outcome } from "@sekhmet/panic/outcome";
import type { Vow } from "@sekhmet/vow";
import type { Rejection } from "./rejection/main/mod.ts";
import type {
	AcceptedByAll,
	Event,
	EventOf,
	SomeSpec,
	StateKind,
	StateOf,
} from "./spec.ts";
import type { Transition } from "./transition.ts";

/**
 * A send, settled or in flight: a main `Vow` (`@sekhmet/vow`) of a main
 * `Outcome` (`@sekhmet/panic/outcome`) of a main `Result`
 * (`@sekhmet/enum/result`), so their methods are at hand: `Ok(Ok(transition))`
 * when the machine moved, `Ok(Err(rejection))` when it did not take the event,
 * or `Panicked` with what the handler threw or rejected with. A panic is
 * reported to the panic runtime's hook exactly once, when the handler throws or
 * rejects, and the machine stays where it was. It settles synchronously when
 * the handler is synchronous and nothing was queued ahead of it.
 *
 * A double fault, a hook that throws while it reports a handler's panic,
 * follows `catchUnwind`'s contract. On a synchronous handler the
 * `Panic (panic/HookFailure)` escapes the call that drained the queue (the send
 * itself, unless something was queued ahead of it), and the machine still
 * takes every queued event: the send settles `Panicked` with the handler's
 * payload, and later sends settle as usual. On an asynchronous handler the
 * send settles `Panicked` with the handler's payload, and the
 * `Panic (panic/HookFailure)` escapes as an unhandled rejection.
 */
export type Sending<M extends SomeSpec> = Vow<
	Outcome<Result<Transition<M>, Rejection<M>>>
>;

/**
 * An event sent from a snapshot: it is taken only if the machine still
 * holds that snapshot when the event's turn comes.
 */
export interface SendFrom<M extends SomeSpec, K extends StateKind<M>> {
	/** The snapshot the event is sent from, narrowed to its kinds */
	readonly state: StateOf<M, K>;
	/** An event every one of those kinds accepts */
	readonly event: EventOf<M, AcceptedByAll<M, K>>;
}

/**
 * The capability to move one machine. Events are taken one at a time, in
 * the order they were sent: an event sent while an async handler is in
 * flight waits its turn, and is handled by the state the machine is in when
 * its turn comes.
 *
 * Its members are function-typed properties, so a view with a wider event
 * type, `{ readonly send: (event: unknown) => unknown }`, is rejected. A
 * method-syntax view, `{ send(event: unknown): unknown }`, still accepts a
 * writer: TypeScript compares bivariantly when the target is a method, the
 * trade-off every writable type (a vow's resolver, `Map.set`) accepts.
 *
 * @template M The machine's spec
 */
export interface Writer<in out M extends SomeSpec> {
	/**
	 * Sends an event to whatever state the machine is in when its turn comes.
	 *
	 * @param event The event
	 * @returns A vow of the transition, the rejection, or the handler's panic
	 */
	readonly send: (event: Event<M>) => Sending<M>;
	/**
	 * Sends an event from a snapshot: only events that snapshot's kinds
	 * accept type-check, and the machine takes it only if it still holds
	 * that very snapshot when the event's turn comes (otherwise `Stale`).
	 *
	 * @param from The snapshot, narrowed, and the event
	 * @returns A vow of the transition, the rejection, or the handler's panic
	 */
	readonly sendFrom: <K extends StateKind<M>>(
		from: SendFrom<M, K>,
	) => Sending<M>;
}

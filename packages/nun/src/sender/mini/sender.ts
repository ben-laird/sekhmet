/**
 * The mini {@linkcode Sender}: the write-only view of a node, handing back
 * mini `Result`s.
 *
 * @module
 */

import type { Result } from "@sekhmet/enum/result/mini";
import { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Ok as Returned } from "@sekhmet/panic/outcome/mini";
import {
	Closed,
	type Closer,
	Done,
	type Ending,
} from "@/src/ending/mini/core.ts";
import { installDispose } from "@/src/kernel/dispose.ts";
import {
	AUDIENCE,
	type GRAPH_KEY,
	PANICS,
	type PLACE,
	type Place,
} from "@/src/kernel/nun.ts";
import type { Presence } from "@/src/presence/mini/core.ts";
import type { Receiver } from "@/src/receiver/mini/core.ts";
import { Ended, Next, type Signal } from "@/src/signal/mini/core.ts";

/**
 * Where a sender's signals go: it takes a signal, or refuses it with how
 * the stream already ended, the same `Ending` the receiver's subscribers
 * heard: `Done()` after `done`, `Closed({ by: "sender" })` after `close`,
 * `Closed({ by: "receiver" })` once the receiver closed.
 *
 * @template T The type of the values
 */
export type Deliver<T> = (signal: Signal<T>) => Result<void, Ending>;

/**
 * Who's listening to a view's node: the count now, and a new presence
 * stream of it. Read a view's with mini's `audience(view)`
 * (`@sekhmet/nun/receiver/mini`) or a main view's `meta.audience()`; each
 * view builds its own once. A self-built sender takes one, so forward what
 * it delivers into: `audience: audience(inner)`.
 */
export interface Audience {
	/**
	 * How many observers are attached to the node now: its subscriptions,
	 * and the operators reading it. An operator stays attached until its
	 * output ends or closes.
	 */
	readonly observers: () => number;
	/**
	 * Who's listening, as a new stream: a receiver of the node's
	 * {@linkcode Presence}, `Joined({ count })` as an observer attaches and
	 * `Left({ count })` as one detaches, with the count each leaves. Only who
	 * calls it pays: a node nobody asked keeps only its count, and the data
	 * stream is untouched.
	 *
	 * - **The current count first.** Each subscriber first hears where the
	 *   count stands, as the event that would have left it there:
	 *   `Left({ count: 0 })` for nobody, otherwise `Joined({ count })`.
	 * - **Trampolined.** A change made while the node is delivering waits in
	 *   the node's mailbox behind all mail queued before it, so it is never
	 *   heard in the middle of a delivery.
	 * - **Its count can be stale.** Each event carries the count it left when
	 *   it happened. Observers that join or leave before it is heard change
	 *   `observers()` but not the event, so code that acts on a count
	 *   (closing, pausing) checks `observers()` when it hears the event, as
	 *   `closeWhenUnobserved` does.
	 * - **Its end.** When the node's stream ends, its subscriptions end and
	 *   its operators stop, so the presence stream hears `Left` down to
	 *   `Left({ count: 0 })`, then ends with `Ended(Ok(Done()))`. On a node
	 *   that already ended, it has ended too.
	 * - **Its own lifetime.** Each call returns a new receiver; closing it
	 *   stops only that one hearing the count. It has an audience of its
	 *   own.
	 */
	readonly presence: () => Receiver<Presence, Ending>;
	/**
	 * Internal: the place of the node it counts, or of the node a derived
	 * sender's origin delivers into, which `graphNode` turns into a handle.
	 * Neither its key nor the key that opens it is exported, so only nun
	 * builds an audience, and only nun reads its place: any other key
	 * panics with `nun/ForgedGraphKey`.
	 */
	readonly [PLACE]: (key: typeof GRAPH_KEY) => Place;
}

/**
 * Internal: the audience and the panic runtime a sender was built with,
 * under keys no public module exports, so mini's `audience` is the one way
 * to its audience, and only nun's own sender combinators reach its runtime.
 *
 * @template T The type of the values it sends
 */
// biome-ignore lint/correctness/noUnusedVariables: a merged interface repeats the class's type parameters
export interface Sender<in T> {
	/** Internal: its audience, which mini's `audience` hands out. */
	readonly [AUDIENCE]: Audience;
	/** Internal: its panic runtime, which the senders derived from it share. */
	readonly [PANICS]: PanicBoundary;
}

/**
 * The write-only view of a node: it sends values, ends the stream, and
 * closes. It has no way to observe, and holds no node, only a way to
 * deliver into one. It is contravariant in `T`: a `Sender<string>` is a
 * `Sender<"a">`.
 *
 * A sender is its own `Lifetime`, owned by nothing. Closing it delivers
 * `Ended(Ok(Closed({ by: "sender" })))` to its receiver's subscribers,
 * however its lifetime ended: `by` names the view, and can't be forged.
 *
 * - `send(value)` delivers `Next(value)`;
 * - `done()` ends the stream: the producer finished
 *   (`Ended(Ok(Done()))`), and the sender's lifetime goes on;
 * - `close()` severs the connection, and ends the sender's lifetime.
 *
 * A sender can't fail a stream: a source that can fail sends `Result`
 * values (`channel<Result<T, E>>`), and `failFast` lifts the first `Err`
 * into the stream's end.
 *
 * `send` and `done` return what its `deliver` returns: `Ok`, or `Err` of
 * how the stream already ended, the same `Ending` its subscribers heard:
 * `Done()` (you finished it), `Closed({ by: "sender" })` (you closed it) or
 * `Closed({ by: "receiver" })` (stop producing).
 *
 * Get one from mini's `channel`; main's `channel` hands out the main
 * `Sender`, whose `send` and `done` return main `Result`s.
 *
 * @template T The type of the values it sends
 *
 * @example
 * ```ts
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { isOk, unwrapErr } from "@sekhmet/enum/result/mini";
 * import { Closed } from "@sekhmet/nun/ending/mini";
 * import { channel, close, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * subscribe(receiver, (signal) => void heard.push(unionKinds(signal)));
 *
 * assertEquals(isOk(sender.send("hi")), true);
 * close(receiver);
 * assertEquals(unwrapErr(sender.send("late")), Closed({ by: "receiver" }));
 * assertEquals(heard, ["Next", "Ended"]);
 * ```
 */
// biome-ignore lint/suspicious/noUnsafeDeclarationMerging: the merged interface types the audience's key, as Struct's does, since isolatedDeclarations forbids a computed class key
export class Sender<in T> {
	readonly #deliver: Deliver<T>;
	readonly #lifetime: Lifetime;

	/**
	 * Builds a sender over a way to deliver, and who's listening to it.
	 * `channel` builds the senders nun hands out; a sender over your own
	 * `deliver` is a write view of your own sink, and forwards its count
	 * from what it delivers into: a channel's sender, a receiver, or an
	 * operator's sink. `audience(sender)` is that audience, so its presence
	 * ends when the audience's does.
	 *
	 * @param options How it delivers, who's listening to it, and the panic
	 *   runtime its lifetime runs its cleanups under
	 *
	 * @example
	 * ```ts
	 * import { isNext, unwrap } from "@sekhmet/nun/signal/mini";
	 * import { audience, channel, subscribe } from "@sekhmet/nun/receiver/mini";
	 * import { Sender } from "@sekhmet/nun/sender/mini";
	 * import { definePanicRuntime } from "@sekhmet/panic/mini";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const panics = definePanicRuntime();
	 * const inner = channel<number>({ panics });
	 * // A sender of words that delivers their lengths, counting inner's audience
	 * const words = new Sender<string>({
	 * 	deliver: (signal) => {
	 * 		if (isNext(signal)) return inner.sender.send(unwrap(signal).length);
	 * 		return inner.sender.done();
	 * 	},
	 * 	audience: audience(inner.receiver),
	 * 	panics,
	 * });
	 * subscribe(inner.receiver, () => {});
	 * assertEquals(audience(words).observers(), 1);
	 * ```
	 */
	constructor({
		deliver,
		audience,
		panics,
	}: {
		readonly deliver: Deliver<T>;
		readonly audience: Audience;
		readonly panics: PanicBoundary;
	}) {
		this.#deliver = deliver;
		// Not enumerable, as a Struct's params aren't: it is read, never compared
		Object.defineProperty(this, AUDIENCE, { value: audience });
		Object.defineProperty(this, PANICS, { value: panics });
		this.#lifetime = new Lifetime({ value: undefined, panics });
		const by: Closer = "sender";
		// On `ending`, not `defer`: the close is delivered before every cleanup
		this.#lifetime.ending.whenDispatched(() => {
			deliver(Ended(Returned(Closed({ by }))));
		});
	}

	/**
	 * Sends a value: delivers `Next(value)`. With no observers attached,
	 * the value is taken and lost, and the result is still `Ok`: ask its
	 * audience first if that matters.
	 *
	 * @param value The value
	 * @returns `Ok`, or `Err` of how the stream already ended: `Done()` or
	 *   `Closed({ by })`
	 */
	send(value: T): Result<void, Ending> {
		return this.#deliver(Next(value));
	}

	/**
	 * Ends the stream: the producer finished. Delivers `Ended(Ok(Done()))`.
	 * The sender's lifetime goes on; `close` ends it. A stream that already
	 * ended refuses it: a second `done()` returns `Err(Done())`.
	 *
	 * @returns `Ok`, or `Err` of how the stream already ended: `Done()` or
	 *   `Closed({ by })`
	 */
	done(): Result<void, Ending> {
		return this.#deliver(Ended(Returned(Done())));
	}

	/**
	 * Closes the sender: ends its lifetime, which delivers
	 * `Ended(Ok(Closed({ by: "sender" })))`. Idempotent; on a stream that
	 * already ended it delivers nothing.
	 */
	close(): void {
		this.#lifetime.end();
	}

	/**
	 * The sender's own lifetime, to adopt into a tree of your own or to
	 * defer cleanups on. Its cause carries nothing: however it ends, the
	 * sender closes with `by: "sender"`. Adopt it into a parent with any
	 * cause with `fromParent: () => undefined`.
	 *
	 * @returns The lifetime
	 */
	lifetime(): Lifetime {
		return this.#lifetime;
	}

	/** Closes the sender at the end of a `using` scope. */
	declare readonly [Symbol.dispose]: () => void;

	static {
		installDispose({
			target: Sender.prototype,
			dispose: function (this: Sender<never>): void {
				this.close();
			},
		});
	}
}

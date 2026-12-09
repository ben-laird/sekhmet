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
	type Closing,
	Done,
	type Ending,
} from "@/src/ending/mini/core.ts";
import { installDispose } from "@/src/kernel/dispose.ts";
import type { Presence } from "@/src/presence/mini/core.ts";
import {
	MINI_PRESENCE,
	presenceOf,
	UNCOUNTED,
} from "@/src/receiver/mini/census.ts";
import type { Receiver } from "@/src/receiver/mini/core.ts";
import { Ended, Next, type Signal } from "@/src/signal/mini/core.ts";

/**
 * Where a sender's signals go: it takes a signal, or refuses it with who
 * already ended the stream (`{ by: "sender" }` after `done` or `close`,
 * `{ by: "receiver" }` once the receiver closed).
 *
 * @template T The type of the values
 */
export type Deliver<T> = (signal: Signal<T>) => Result<void, Closing>;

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
 * who already ended the stream: `{ by: "sender" }` (you did, with `done` or
 * `close`) or `{ by: "receiver" }` (stop producing).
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
 * assertEquals(unwrapErr(sender.send("late")), { by: "receiver" });
 * assertEquals(heard, ["Next", "Ended"]);
 * ```
 */
export class Sender<in T> {
	readonly #deliver: Deliver<T>;
	readonly #panics: PanicBoundary;
	readonly #lifetime: Lifetime<undefined, undefined>;

	/**
	 * Builds a sender over a way to deliver. `channel` builds the senders
	 * nun hands out; a sender over your own `deliver` is a write view of
	 * your own sink.
	 *
	 * @param options How it delivers, and the panic runtime its lifetime
	 *   runs its cleanups under
	 */
	constructor({
		deliver,
		panics,
	}: {
		readonly deliver: Deliver<T>;
		readonly panics: PanicBoundary;
	}) {
		this.#deliver = deliver;
		this.#panics = panics;
		this.#lifetime = new Lifetime<undefined, undefined>({
			value: undefined,
			panics,
			disposeCause: undefined,
		});
		const by: Closer = "sender";
		// On `ending`, not `defer`: the close is delivered before every cleanup
		this.#lifetime.ending.whenDispatched(() => {
			deliver(Ended(Returned(Closed({ by }))));
		});
	}

	/**
	 * Sends a value: delivers `Next(value)`.
	 *
	 * @param value The value
	 * @returns `Ok`, or `Err` of who already ended the stream
	 */
	send(value: T): Result<void, Closing> {
		return this.#deliver(Next(value));
	}

	/**
	 * Ends the stream: the producer finished. Delivers `Ended(Ok(Done()))`.
	 * The sender's lifetime goes on; `close` ends it.
	 *
	 * @returns `Ok`, or `Err` of who already ended the stream
	 */
	done(): Result<void, Closing> {
		return this.#deliver(Ended(Returned(Done())));
	}

	/**
	 * Closes the sender: ends its lifetime, which delivers
	 * `Ended(Ok(Closed({ by: "sender" })))`. Idempotent; on a stream that
	 * already ended it delivers nothing.
	 */
	close(): void {
		this.#lifetime.end(undefined);
	}

	/**
	 * The sender's own lifetime, to adopt into a tree of your own or to
	 * defer cleanups on. Its cause carries nothing: however it ends, the
	 * sender closes with `by: "sender"`. Adopt it into a parent with any
	 * cause with `fromParent: () => undefined`.
	 *
	 * @returns The lifetime
	 */
	lifetime(): Lifetime<undefined, undefined> {
		return this.#lifetime;
	}

	/**
	 * How many observers are attached to the node it sends into now: the
	 * receiver's subscriptions, and the operators reading it. A sender
	 * over your own `deliver` has no node nun can count, so it is `0`.
	 *
	 * @returns The count
	 */
	observers(): number {
		return UNCOUNTED.observers();
	}

	/**
	 * Who's listening to the node it sends into, as a new stream:
	 * `Joined({ count })` and `Left({ count })`, the current count first,
	 * as the receiver's `presence` hands out. `Left({ count: 0 })` says no
	 * one is listening any more, so a producer can pause. A sender over
	 * your own `deliver` has no node nun can count: its stream hears
	 * `Left({ count: 0 })` and nothing more.
	 *
	 * @returns A receiver of who's listening
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic/mini";
	 * import { channel, subscribe } from "@sekhmet/nun/receiver/mini";
	 * import { isLeftAnd } from "@sekhmet/nun/presence/mini";
	 * import { isNext, unwrap } from "@sekhmet/nun/signal/mini";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
	 * let paused = true;
	 * subscribe(sender.presence(), (signal) => {
	 * 	if (isNext(signal)) {
	 * 		paused = isLeftAnd(unwrap(signal), ({ count }) => count === 0);
	 * 	}
	 * });
	 *
	 * const subscription = subscribe(receiver, () => {});
	 * assertEquals(paused, false);
	 * subscription.close();
	 * assertEquals(paused, true);
	 * ```
	 */
	presence(): Receiver<Presence, Ending> {
		return presenceOf({
			census: UNCOUNTED,
			panics: this.#panics,
			forms: MINI_PRESENCE,
		});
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

/**
 * The `Sender` for method chaining: the write-only view of a node, handing
 * back main `Result`s. It sends values, ends the stream (`done`) and
 * closes, and can't observe.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import type { Sender } from "@sekhmet/nun/sender";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender } = channel<string>({ panics: definePanicRuntime() });
 * const narrow: Sender<"a"> = sender;
 * assertEquals(narrow.send("a").isOk(), true);
 * ```
 *
 * @module
 */

import { Result } from "@sekhmet/enum/result";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Ending } from "@/src/ending/main/mod.ts";
import type { Closing } from "@/src/ending/mini/core.ts";
import type { Presence } from "@/src/presence/main/mod.ts";
import type { Receiver } from "@/src/receiver/main/receiver.ts";
import { Signal } from "@/src/signal/main/mod.ts";
import * as mini from "../mini/mod.ts";

/**
 * Where a main sender's signals go: it takes a main signal, whose end is a
 * main `Outcome` of a main `Ending`, and returns a main `Result`: `Ok`, or
 * `Err` of who already ended the stream.
 *
 * @template T The type of the values
 */
export type Deliver<T> = (signal: Signal<T>) => Result<void, Closing>;

/**
 * Who's listening to what a main sender delivers into, as mini's
 * {@linkcode mini.Audience}, whose presence stream is a main receiver of
 * main `Presence`s. A main channel's sender, a main receiver and a main
 * operator's sink each are one.
 */
export interface Audience extends mini.Audience {
	/** A new main presence stream: the current count first, then every change. */
	readonly presence: () => Receiver<Presence, Ending>;
}

/**
 * The write-only view of a node, as mini's {@linkcode mini.Sender}, whose
 * `send` and `done` return main `Result`s. It is contravariant in `T`: a
 * `Sender<string>` is a `Sender<"a">`.
 *
 * - `send(value)` delivers `Next(value)`;
 * - `done()` ends the stream: the producer finished
 *   (`Ended(Ok(Done()))`), and the sender's lifetime goes on;
 * - `close()` severs the connection, delivering
 *   `Ended(Ok(Closed({ by: "sender" })))`, and ends the sender's lifetime.
 *
 * Get one from `channel`.
 *
 * @template T The type of the values it sends
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * receiver.subscribe((signal) => void heard.push(unionKinds(signal)));
 *
 * assertEquals(sender.send("hi").isOk(), true);
 * receiver.close();
 * assertEquals(sender.send("late").unwrapErr(), { by: "receiver" });
 * assertEquals(heard, ["Next", "Ended"]);
 * ```
 */
export class Sender<in T> extends mini.Sender<T> {
	readonly #audience: Audience;

	/**
	 * Builds a sender over a way to deliver, and who's listening to it.
	 * `channel` builds the senders nun hands out; a sender over your own
	 * `deliver` is a write view of your own sink, hears main signals, and
	 * forwards its count from what it delivers into: a main channel's
	 * sender, a main receiver, or a main operator's sink. Its `observers()`
	 * and `presence()` are its audience's, so its presence ends when its
	 * audience's does.
	 *
	 * @param options How it delivers, who's listening to it, and the panic
	 *   runtime its lifetime runs its cleanups under
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { channel } from "@sekhmet/nun";
	 * import { Sender } from "@sekhmet/nun/sender";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const panics = definePanicRuntime();
	 * const inner = channel<number>({ panics });
	 * // A sender of words that delivers their lengths, counting inner's audience
	 * const words = new Sender<string>({
	 * 	deliver: (signal) => {
	 * 		if (signal.isNext()) return inner.sender.send(signal.unwrap().length);
	 * 		return inner.sender.done();
	 * 	},
	 * 	audience: inner.receiver,
	 * 	panics,
	 * });
	 * inner.receiver.subscribe(() => {});
	 * assertEquals(words.observers(), 1);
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
		super({
			deliver: (signal) => {
				return deliver(
					Signal.fromMini(signal).mapEnded((outcome) => {
						return outcome.map((ending) => Ending.fromMini(ending));
					}),
				);
			},
			audience,
			panics,
		});
		this.#audience = audience;
	}

	/**
	 * Sends a value: delivers `Next(value)`. With no observers attached,
	 * the value is taken and lost, and the result is still `Ok`: ask
	 * {@linkcode Sender.observers} first if that matters.
	 *
	 * @param value The value
	 * @returns `Ok`, or `Err` of who already ended the stream
	 */
	override send(value: T): Result<void, Closing> {
		return Result.fromMini(super.send(value));
	}

	/**
	 * Ends the stream: the producer finished. Delivers `Ended(Ok(Done()))`.
	 * The sender's lifetime goes on; `close` ends it.
	 *
	 * @returns `Ok`, or `Err` of who already ended the stream
	 */
	override done(): Result<void, Closing> {
		return Result.fromMini(super.done());
	}

	/**
	 * Who's listening to the node it sends into, as a new main stream of
	 * main `Presence`s: `Joined({ count })` and `Left({ count })`, the
	 * current count first, as the receiver's `presence` hands out.
	 * `Left({ count: 0 })` says no one is listening any more, so a producer
	 * can pause. It is its audience's presence, and ends when that does.
	 *
	 * @returns A main receiver of who's listening
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { channel } from "@sekhmet/nun";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
	 * let paused = true;
	 * sender.presence().subscribe((signal) => {
	 * 	signal.inspect((presence) => {
	 * 		paused = presence.isLeftAnd(({ count }) => count === 0);
	 * 	});
	 * });
	 *
	 * const subscription = receiver.subscribe(() => {});
	 * assertEquals(paused, false);
	 * subscription.close();
	 * assertEquals(paused, true);
	 * ```
	 */
	override presence(): Receiver<Presence, Ending> {
		return this.#audience.presence();
	}
}

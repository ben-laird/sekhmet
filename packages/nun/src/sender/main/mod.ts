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
import { MAIN_PRESENCE } from "@/src/receiver/main/forms.ts";
import { Receiver } from "@/src/receiver/main/receiver.ts";
import { presenceOf, UNCOUNTED } from "@/src/receiver/mini/census.ts";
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
	readonly #panics: PanicBoundary;

	/**
	 * Builds a sender over a way to deliver. `channel` builds the senders
	 * nun hands out; a sender over your own `deliver` is a write view of
	 * your own sink, and hears main signals.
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
		super({
			deliver: (signal) => {
				return deliver(
					Signal.fromMini(signal).mapEnded((outcome) => {
						return outcome.map((ending) => Ending.fromMini(ending));
					}),
				);
			},
			panics,
		});
		this.#panics = panics;
	}

	/**
	 * Sends a value: delivers `Next(value)`.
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
	 * can pause. A sender over your own `deliver` has no node nun can
	 * count: its stream hears `Left({ count: 0 })` and nothing more.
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
		return Receiver.fromMini(
			presenceOf({
				census: UNCOUNTED,
				panics: this.#panics,
				forms: MAIN_PRESENCE,
			}),
		);
	}
}

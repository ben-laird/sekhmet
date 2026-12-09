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

import type { Result } from "@sekhmet/enum/result";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Ok } from "@sekhmet/panic/outcome";
import { Done, Ending } from "@/src/ending/main/mod.ts";
import type { Presence } from "@/src/presence/main/mod.ts";
import type { Receiver } from "@/src/receiver/main/receiver.ts";
import { Ended, Next, Signal } from "@/src/signal/main/mod.ts";
import * as mini from "../mini/mod.ts";

/**
 * Where a main sender's signals go: it takes a main signal, whose end is a
 * main `Outcome` of a main `Ending`, and returns a main `Result`: `Ok`, or
 * `Err` of how the stream already ended, a main `Ending`: `Done()` after
 * `done`, `Closed({ by: "sender" })` after `close`, `Closed({ by:
 * "receiver" })` once the receiver closed.
 *
 * @template T The type of the values
 */
export type Deliver<T> = (signal: Signal<T>) => Result<void, Ending>;

/**
 * Who's listening to a main view's node, as mini's
 * {@linkcode mini.Audience}, whose presence stream is a main receiver of
 * main `Presence`s. Read a main view's with `meta.audience()`; a
 * self-built main sender takes one, so forward what it delivers into:
 * `audience: inner.meta.audience()`.
 */
export interface Audience extends mini.Audience {
	/** A new main presence stream: the current count first, then every change. */
	readonly presence: () => Receiver<Presence, Ending>;
}

/**
 * What you read about a main view, never what you do to it: a main
 * `Sender`'s, `Receiver`'s and operator sink's `meta`, set once as the view
 * is built, so reading it allocates nothing. What acts on the stream
 * (`send`, `subscribe`, `close`, `values`, `lifetime()`) stays on the view.
 */
export interface Meta {
	/**
	 * Who's listening to the view's node: its main audience, built once per
	 * view, so every call hands out the same one.
	 */
	readonly audience: () => Audience;
}

/**
 * The write-only view of a node, as mini's {@linkcode mini.Sender}, whose
 * `send` and `done` return main `Result`s of main `Ending`s: `Ok`, or `Err`
 * of how the stream already ended, the same `Ending` its subscribers heard.
 * It is contravariant in `T`: a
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
 * import { Closed } from "@sekhmet/nun/ending";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * receiver.subscribe((signal) => void heard.push(unionKinds(signal)));
 *
 * assertEquals(sender.send("hi").isOk(), true);
 * receiver.close();
 * assertEquals(sender.send("late").unwrapErr(), Closed({ by: "receiver" }));
 * assertEquals(heard, ["Next", "Ended"]);
 * ```
 */
export class Sender<in T> extends mini.Sender<T> {
	readonly #deliver: Deliver<T>;

	/**
	 * What you read about the sender: `audience()`, the audience it was
	 * built with.
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { channel } from "@sekhmet/nun";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
	 * let paused = true;
	 * sender.meta.audience().presence().subscribe((signal) => {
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
	readonly meta: Meta;

	/**
	 * Builds a sender over a way to deliver, and who's listening to it.
	 * `channel` builds the senders nun hands out; a sender over your own
	 * `deliver` is a write view of your own sink, hears main signals, and
	 * forwards its count from what it delivers into: a main channel's
	 * sender, a main receiver, or a main operator's sink. Its
	 * `meta.audience()` is that audience, so its presence ends when the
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
	 * 	audience: inner.receiver.meta.audience(),
	 * 	panics,
	 * });
	 * inner.receiver.subscribe(() => {});
	 * assertEquals(words.meta.audience().observers(), 1);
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
		this.#deliver = deliver;
		this.meta = { audience: () => audience };
	}

	/**
	 * Sends a value: delivers `Next(value)`. With no observers attached,
	 * the value is taken and lost, and the result is still `Ok`: ask its
	 * `meta.audience()` first if that matters.
	 *
	 * @param value The value
	 * @returns `Ok`, or `Err` of how the stream already ended: a main
	 *   `Done()` or `Closed({ by })`
	 */
	override send(value: T): Result<void, Ending> {
		return this.#deliver(Next(value));
	}

	/**
	 * Ends the stream: the producer finished. Delivers `Ended(Ok(Done()))`.
	 * The sender's lifetime goes on; `close` ends it. A stream that already
	 * ended refuses it: a second `done()` returns `Err(Done())`.
	 *
	 * @returns `Ok`, or `Err` of how the stream already ended: a main
	 *   `Done()` or `Closed({ by })`
	 */
	override done(): Result<void, Ending> {
		return this.#deliver(Ended(Ok(Done())));
	}
}

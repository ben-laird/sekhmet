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
}

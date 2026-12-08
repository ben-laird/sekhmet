/**
 * The {@linkcode Sender}: the write-only view of a node.
 *
 * @module
 */

import { Err, Ok, type Result } from "@sekhmet/enum/result";
import type { Result as MiniResult } from "@sekhmet/enum/result/mini";
import { isErr, unwrapErr } from "@sekhmet/enum/result/mini";
import { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { installDispose } from "@/src/kernel/dispose.ts";
import {
	Closed,
	type Closer,
	Done,
	Failed,
	Next,
	type Signal,
	type Terminal,
} from "@/src/signal/mini/core.ts";

/**
 * Where a sender's signals go: it takes a signal, or refuses it with the
 * terminal that closed it.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 */
export type Deliver<T, E = never> = (
	signal: Signal<T, E>,
) => MiniResult<void, Terminal<unknown>>;

/**
 * The write-only view of a node: it sends values, ends the stream, and
 * closes. It has no way to observe, and holds no node, only a way to
 * deliver into one. It is contravariant in `T`: a `Sender<string>` is a
 * `Sender<"a">`.
 *
 * A sender is its own `Lifetime`, owned by nothing. Closing it delivers
 * `Closed({ by: "sender" })` to its receiver's subscribers.
 *
 * - `send(value)` delivers `Next(value)`;
 * - `done()` and `fail(error)` end the stream (the producer finished, or
 *   failed);
 * - `close()` severs the connection, and ends the sender's lifetime.
 *
 * Each delivery returns `Ok`, or `Err` of the terminal that already closed
 * the node: a sender can't send after its stream ended or its receiver
 * closed.
 *
 * Get one from `channel`.
 *
 * @template T The type of the values it sends
 * @template E The type of the error a failure holds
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
 * sender.close();
 * assertEquals(sender.send("late").isErr(), true);
 * assertEquals(heard, ["Next", "Closed"]);
 * ```
 */
export class Sender<in T, in E = never> {
	readonly #deliver: Deliver<T, E>;
	readonly #lifetime: Lifetime<undefined, Closer>;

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
		readonly deliver: Deliver<T, E>;
		readonly panics: PanicBoundary;
	}) {
		this.#deliver = deliver;
		this.#lifetime = new Lifetime<undefined, Closer>({
			value: undefined,
			panics,
			disposeCause: "sender",
		});
		this.#lifetime.defer((by) => {
			deliver(Closed({ by }));
		});
	}

	/**
	 * Sends a value: delivers `Next(value)`.
	 *
	 * @param value The value
	 * @returns `Ok`, or `Err` of the terminal that already closed the node
	 */
	send(value: T): Result<void, Terminal<unknown>> {
		return this.#send(Next(value));
	}

	/**
	 * Ends the stream: the producer finished. Delivers `Done()`.
	 *
	 * @returns `Ok`, or `Err` of the terminal that already closed the node
	 */
	done(): Result<void, Terminal<unknown>> {
		return this.#send(Done());
	}

	/**
	 * Ends the stream: the producer failed. Delivers `Failed(error)`.
	 *
	 * @param error What it failed with
	 * @returns `Ok`, or `Err` of the terminal that already closed the node
	 */
	fail(error: E): Result<void, Terminal<unknown>> {
		return this.#send(Failed(error));
	}

	/**
	 * Closes the sender: ends its lifetime, which delivers
	 * `Closed({ by: "sender" })`. Idempotent; on a node already closed it
	 * delivers nothing.
	 */
	close(): void {
		this.#lifetime.end("sender");
	}

	/**
	 * The sender's own lifetime, to adopt into a tree of your own or to
	 * defer cleanups on. Ending it with a cause closes the sender with that
	 * cause as the `Closed` signal's `by`.
	 *
	 * @returns The lifetime
	 */
	lifetime(): Lifetime<undefined, Closer> {
		return this.#lifetime;
	}

	/** Closes the sender at the end of a `using` scope. */
	declare readonly [Symbol.dispose]: () => void;

	static {
		installDispose({
			target: Sender.prototype,
			dispose: function (this: Sender<never, never>): void {
				this.close();
			},
		});
	}

	#send(signal: Signal<T, E>): Result<void, Terminal<unknown>> {
		const delivered = this.#deliver(signal);
		if (isErr(delivered)) {
			return Err(unwrapErr(delivered));
		}
		return Ok(undefined);
	}
}

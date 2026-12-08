/**
 * `channel` for method chaining: a new node, handed out as a sender and a
 * main receiver.
 *
 * @module
 */

import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Receiver } from "@/src/receiver/main/mod.ts";
import { channel as miniChannel } from "@/src/receiver/mini/channel.ts";
import type { Sender } from "@/src/sender/sender.ts";

/**
 * What `channel` hands out: the node's two views, never the node.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds; `never`, the default,
 *   for a stream that can't fail
 */
export interface Channel<T, E = never> {
	/** The write-only view. */
	readonly sender: Sender<T, E>;
	/** The read-only view, with every combinator as a method. */
	readonly receiver: Receiver<T, E>;
}

/**
 * Makes a new node and hands out its two views: a sender that only sends,
 * and a receiver that only receives, with every combinator as a method.
 * Each is its own lifetime, owned by nothing; closing either severs the
 * connection, delivering `Closed({ by })` to the receiver's subscribers.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds; `never`, the default,
 *   for a stream that can't fail
 * @param options The panic runtime the node's observers and the views'
 *   lifetimes run under
 * @returns The sender and the receiver
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { isNext, unwrapNext } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * receiver.map((n) => n * 2).subscribe((signal) => {
 * 	if (isNext(signal)) heard.push(unwrapNext(signal));
 * });
 *
 * sender.send(21);
 * assertEquals(heard, [42]);
 * ```
 */
export function channel<T, E = never>(options: {
	readonly panics: PanicBoundary;
}): Channel<T, E> {
	const { sender, receiver } = miniChannel<T, E>(options);
	return { sender, receiver: Receiver.fromMini(receiver) };
}

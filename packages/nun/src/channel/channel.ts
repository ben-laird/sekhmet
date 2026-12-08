/**
 * `channel` for method chaining: a new node, handed out as a sender and a
 * main receiver.
 *
 * @module
 */

import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Ending } from "@/src/ending/main/mod.ts";
import { Receiver } from "@/src/receiver/main/mod.ts";
import { open } from "@/src/receiver/mini/node.ts";
import type { Sender } from "@/src/sender/sender.ts";

/**
 * What `channel` hands out: the node's two views, never the node.
 *
 * @template T The type of the values
 */
export interface Channel<T> {
	/** The write-only view. */
	readonly sender: Sender<T>;
	/** The read-only view, with every combinator as a method. */
	readonly receiver: Receiver<T>;
}

/**
 * Makes a new node and hands out its two views: a sender that only sends,
 * and a receiver that only receives, with every combinator as a method.
 * Its ends are main `Ending`s, so the receiver is a `Receiver<T, Ending>`
 * of main values throughout.
 * Each is its own lifetime, owned by nothing; closing either severs the
 * connection, delivering `Ended(Ok(Closed({ by })))` to the receiver's
 * subscribers, with the view's own closer as `by`.
 *
 * `channel()` returns `{ sender, receiver }` only. Under `using`, bind the
 * receiver first and the sender second: bindings dispose in reverse, so
 * the sender closes first and the stream ends with `by: "sender"`.
 *
 * @template T The type of the values
 * @param options The panic runtime the node's observers and the views'
 *   lifetimes run under
 * @returns The sender and the receiver
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * receiver.map((n) => n * 2).subscribe((signal) => {
 * 	signal.inspect((value) => void heard.push(value));
 * });
 *
 * sender.send(21);
 * assertEquals(heard, [42]);
 * ```
 */
export function channel<T>(options: {
	readonly panics: PanicBoundary;
}): Channel<T> {
	const { sender, receiver } = open<T, Ending>({
		panics: options.panics,
		endOf: (ending) => Ending.fromMini(ending),
	});
	return { sender, receiver: Receiver.fromMini(receiver) };
}

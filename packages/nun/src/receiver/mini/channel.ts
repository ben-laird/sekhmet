/**
 * `channel`: a new node, handed out as its two views.
 *
 * @module
 */

import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Closed, type Ending } from "@/src/ending/mini/core.ts";
import { Sender } from "@/src/sender/mini/sender.ts";
import type { Receiver } from "./core.ts";
import { open } from "./node.ts";
import { observers, presence } from "./presence.ts";

/**
 * What `channel` hands out: the node's two views, never the node.
 *
 * @template T The type of the values
 */
export interface Channel<T> {
	/** The write-only view. */
	readonly sender: Sender<T>;
	/** The read-only view. */
	readonly receiver: Receiver<T, Ending>;
}

/**
 * Makes a new node and hands out its two views: a sender that only sends,
 * and a receiver that only receives. Each is its own lifetime, owned by
 * nothing; closing either severs the connection, delivering
 * `Ended(Ok(Closed({ by })))` to the receiver's subscribers, with the
 * view's own closer as `by`.
 *
 * Bind the receiver first and the sender second under `using`, so the
 * sender, disposed first, closes the stream with `by: "sender"`.
 *
 * @template T The type of the values
 * @param options The panic runtime the node's observers and the views'
 *   lifetimes run under
 * @returns The sender and the receiver
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { channel, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * subscribe(receiver, (signal) => void heard.push(unionKinds(signal)));
 *
 * sender.send("hi");
 * sender.close();
 * assertEquals(heard, ["Next", "Ended"]);
 * ```
 */
export function channel<T>(options: {
	readonly panics: PanicBoundary;
}): Channel<T> {
	const { deliver, receiver } = open<T, Ending>({
		panics: options.panics,
		closed: Closed({ by: "receiver" }),
	});
	return {
		sender: new Sender<T>({
			deliver,
			audience: {
				observers: () => observers(receiver),
				presence: () => presence(receiver),
			},
			panics: options.panics,
		}),
		receiver,
	};
}

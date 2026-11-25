/**
 * `channel`: a new node, handed out as its two views.
 *
 * @module
 */

import type { LifetimePanics } from "@sekhmet/lifetime";
import { Nun } from "@/src/kernel/nun.ts";
import { Sender } from "@/src/sender/sender.ts";
import type { Receiver } from "./core.ts";
import { receiverOf } from "./node.ts";

/**
 * What `channel` hands out: the node's two views, never the node.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 */
export interface Channel<T, E = never> {
	/** The write-only view. */
	readonly sender: Sender<T, E>;
	/** The read-only view. */
	readonly receiver: Receiver<T, E>;
}

/**
 * Makes a new node and hands out its two views: a sender that only sends,
 * and a receiver that only receives. Each is its own lifetime, owned by
 * nothing; closing either severs the connection, delivering
 * `Closed({ by })` to the receiver's subscribers.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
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
 * assertEquals(heard, ["Next", "Closed"]);
 * ```
 */
export function channel<T, E = never>(options: {
	readonly panics: LifetimePanics;
}): Channel<T, E> {
	const { panics } = options;
	const node = new Nun<T, E>(panics.catchUnwind);
	return {
		sender: new Sender<T, E>({
			deliver: (signal) => node.deliver(signal),
			panics,
		}),
		receiver: receiverOf({ node, panics, release: () => {} }),
	};
}

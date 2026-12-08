/**
 * `channel`: a new node, handed out as its two views.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { Some } from "@sekhmet/enum/option/mini";
import { Err, isErr, Ok, unwrapErr } from "@sekhmet/enum/result/mini";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import { Closed, type Closing, type Ending } from "@/src/ending/mini/core.ts";
import { Nun } from "@/src/kernel/nun.ts";
import { Sender } from "@/src/sender/sender.ts";
import type { Receiver } from "./core.ts";
import { receiverOf } from "./node.ts";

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
	const { panics } = options;
	const node = new Nun<T, Ending>({ panics });
	return {
		sender: new Sender<T>({
			deliver: (signal) => {
				const delivered = node.deliver(signal);
				if (isErr(delivered)) {
					return Err(refusal(unwrapErr(delivered)));
				}
				return Ok(undefined);
			},
			panics,
		}),
		receiver: receiverOf({
			node,
			panics,
			closed: Some(Closed({ by: "receiver" })),
			release: () => {},
		}),
	};
}

/**
 * Who a channel's refusal names. Only the sender and a receiver's close
 * end a channel's node: `Done` or a sender's `Closed` is the sender's own
 * end, and a receiver's `Closed` is the receiver's.
 */
function refusal(end: Outcome<Ending>): Closing {
	const sender: Closing = { by: "sender" };
	return match(end)({
		Ok: (ending) => {
			return match(ending)({
				Done: () => sender,
				Closed: (closing) => closing,
			});
		},
		Panicked: () => sender,
	});
}

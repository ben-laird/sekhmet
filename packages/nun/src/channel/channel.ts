/**
 * `channel` for method chaining: a new node, handed out as a sender and a
 * main receiver.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { Result } from "@sekhmet/enum/result";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Ok, Panicked } from "@sekhmet/panic/outcome/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { Closed, type Ending } from "@/src/ending/main/mod.ts";
import { CENSUS, type Census } from "@/src/kernel/nun.ts";
import type { Presence } from "@/src/presence/main/mod.ts";
import { MAIN_PRESENCE } from "@/src/receiver/main/forms.ts";
import { Receiver } from "@/src/receiver/main/mod.ts";
import { presenceOf } from "@/src/receiver/mini/census.ts";
import { open } from "@/src/receiver/mini/node.ts";
import { type Deliver, Sender } from "@/src/sender/main/mod.ts";
import type { Signal } from "@/src/signal/main/mod.ts";
import {
	Ended,
	type Signal as MiniSignal,
	Next,
} from "@/src/signal/mini/core.ts";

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
	const { deliver, receiver } = open<T, Ending>({
		panics: options.panics,
		closed: Closed({ by: "receiver" }),
	});
	return {
		sender: new CountedSender<T>({
			deliver: (signal) => Result.fromMini(deliver(toMini(signal))),
			panics: options.panics,
			census: getStructParams(receiver)[CENSUS],
		}),
		receiver: Receiver.fromMini(receiver),
	};
}

/**
 * The node holds mini signals, so a mini observer of a main receiver hears
 * mini ones; main's `subscribe` converts each as it hands it out.
 */
function toMini<T>(signal: Signal<T>): MiniSignal<T, Ending> {
	return match(signal)({
		Next: (value) => Next<T, Ending>(value),
		Ended: (outcome) => {
			return Ended<T, Ending>(
				match(outcome)({
					Ok: (ending) => Ok(ending),
					Panicked: (payload) => Panicked(payload),
				}),
			);
		},
	});
}

/** A main channel's sender: it counts who's listening to the node it sends into. */
class CountedSender<in T> extends Sender<T> {
	readonly #census: Census;
	readonly #panics: PanicBoundary;

	constructor({
		deliver,
		panics,
		census,
	}: {
		readonly deliver: Deliver<T>;
		readonly panics: PanicBoundary;
		readonly census: Census;
	}) {
		super({ deliver, panics });
		this.#census = census;
		this.#panics = panics;
	}

	override observers(): number {
		return this.#census.observers();
	}

	override presence(): Receiver<Presence, Ending> {
		return Receiver.fromMini(
			presenceOf({
				census: this.#census,
				panics: this.#panics,
				forms: MAIN_PRESENCE,
			}),
		);
	}
}

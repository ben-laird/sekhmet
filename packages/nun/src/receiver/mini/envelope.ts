/**
 * Userland envelopes, as user code would write them: `stamp` wraps each
 * value in an {@linkcode Envelope} and `unwrap` takes it back out. The
 * kernel never sees an envelope; its payload stays bare.
 *
 * @module
 */

import type { Scheduler } from "@/src/scheduler/scheduler.ts";
import type { Receiver } from "./core.ts";
import { map } from "./transform.ts";

/**
 * A payload with where it sits in its source's order, and when it passed.
 *
 * @template P The type of the payload
 */
export interface Envelope<P> {
	/** Its position in the stamped stream, from 0. */
	readonly seq: number;
	/** The scheduler's time when it was stamped. */
	readonly time: number;
	/** The payload. */
	readonly payload: P;
}

/**
 * Makes a combinator that stamps each value with its position and the
 * scheduler's time. Each receiver it is applied to counts from 0 on its
 * own. Chain it with `let`: `receiver.let(stamp({ scheduler }))`.
 *
 * The combinator is generic: it infers the payload and end types from the
 * receiver it is applied to, so `stamp` takes no type arguments.
 *
 * @param options The scheduler whose clock stamps the time
 * @returns The combinator
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun/channel";
 * import { type Envelope, stamp, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { VirtualScheduler } from "@sekhmet/nun/scheduler";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const scheduler = new VirtualScheduler();
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: Envelope<string>[] = [];
 * subscribe(stamp({ scheduler })(receiver), (signal) => {
 * 	match(signal)({
 * 		Next: (value) => void heard.push(value),
 * 		Ended: () => undefined,
 * 	});
 * });
 *
 * scheduler.schedule({ work: () => void sender.send("a"), delay: 5 });
 * scheduler.run();
 * assertEquals(heard, [{ seq: 0, time: 5, payload: "a" }]);
 * ```
 */
export function stamp(options: {
	readonly scheduler: Scheduler;
}): <P, R>(source: Receiver<P, R>) => Receiver<Envelope<P>, R> {
	const { scheduler } = options;
	return <P, R>(source: Receiver<P, R>): Receiver<Envelope<P>, R> => {
		let seq = 0;
		return map(source, (payload): Envelope<P> => {
			const stamped = { seq, time: scheduler.now(), payload };
			seq += 1;
			return stamped;
		});
	};
}

/**
 * Takes each envelope's payload back out.
 *
 * @template P The type of the payloads
 * @template R The type of the end
 * @param self A receiver of envelopes
 * @returns A receiver of their payloads
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun/channel";
 * import { type Envelope, subscribe, unwrap } from "@sekhmet/nun/receiver/mini";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<Envelope<string>>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * subscribe(unwrap(receiver), (signal) => {
 * 	match(signal)({
 * 		Next: (value) => void heard.push(value),
 * 		Ended: () => undefined,
 * 	});
 * });
 *
 * sender.send({ seq: 0, time: 0, payload: "a" });
 * assertEquals(heard, ["a"]);
 * ```
 */
export function unwrap<P, R>(self: Receiver<Envelope<P>, R>): Receiver<P, R> {
	return map(self, (envelope) => envelope.payload);
}

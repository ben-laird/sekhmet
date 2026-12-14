/**
 * Main's `stamp`: a combinator that stamps each value with its position and
 * the scheduler's time, returning a main `Receiver`. Hand-written: it
 * returns a generic function, which a generated main can't wrap.
 *
 * @module
 */

import type { Receiver } from "@/src/receiver/mini/core.ts";
import {
	type Envelope,
	stamp as stampMini,
} from "@/src/receiver/mini/envelope.ts";
import type { Scheduler } from "@/src/scheduler/scheduler.ts";
import { Receiver as MainReceiver } from "./receiver.ts";

/**
 * Makes a combinator that stamps each value with its position and the
 * scheduler's time, as a main `Receiver` of envelopes. Each receiver it is
 * applied to counts from 0 on its own. Chain it with `through`:
 * `receiver.through(stamp({ scheduler }))`. The combinator is generic: it
 * infers the payload and end types from the receiver it is applied to, so
 * `stamp` takes no type arguments.
 *
 * @param options The scheduler whose clock stamps the time
 * @returns The combinator
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, type Envelope, stamp, VirtualScheduler } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const scheduler = new VirtualScheduler();
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: Envelope<string>[] = [];
 * stamp({ scheduler })(receiver).subscribe((signal) => {
 * 	signal.inspect((value) => void heard.push(value));
 * });
 *
 * scheduler.schedule({ work: () => void sender.send("a"), delay: 5 });
 * scheduler.run();
 * assertEquals(heard, [{ seq: 0, time: 5, payload: "a" }]);
 * ```
 */
export function stamp(options: {
	readonly scheduler: Scheduler;
}): <P, R>(source: Receiver<P, R>) => MainReceiver<Envelope<P>, R> {
	const stampAll = stampMini(options);
	return <P, R>(source: Receiver<P, R>): MainReceiver<Envelope<P>, R> => {
		return MainReceiver.fromMini(stampAll(source));
	};
}

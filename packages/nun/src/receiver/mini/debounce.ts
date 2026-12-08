/**
 * Time: `debounce`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { isPanicked } from "@sekhmet/panic/outcome/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import type { Cancel, Scheduler } from "@/src/scheduler/scheduler.ts";
import { Next } from "@/src/signal/mini/core.ts";
import type { Receiver } from "./core.ts";
import { isErrEnd } from "./failure.ts";
import { lift } from "./node.ts";

/** How `debounce` waits. */
export interface DebounceOptions {
	/** How long the source must stay quiet, in milliseconds. */
	readonly delay: number;
	/** The clock and timers it waits on. */
	readonly scheduler: Scheduler;
}

/**
 * Passes a value on only once the source has been quiet for `delay`: each
 * value restarts the wait, and only the last one before the quiet passes.
 *
 * On a clean end (`Ok(Done())`, `Ok(Closed({ by }))`), a value still
 * waiting is passed on first, then the end. On a failed end (`Panicked`,
 * or `failFast`'s `Ok(Err(error))`), a waiting value is dropped and the end
 * passes at once. Closing the receiver cancels the wait.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The source
 * @param options The quiet time, and the scheduler to wait on
 * @returns A receiver of the values that survived the wait
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, debounce, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { VirtualScheduler } from "@sekhmet/nun/scheduler";
 * import { inspect } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const scheduler = new VirtualScheduler();
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * subscribe(debounce(receiver, { delay: 40, scheduler }), (signal) => {
 * 	inspect(signal, (text) => void heard.push(`${text}@${scheduler.now()}`));
 * });
 *
 * scheduler.schedule({ work: () => void sender.send("r"), delay: 0 });
 * scheduler.schedule({ work: () => void sender.send("re"), delay: 10 });
 * scheduler.schedule({ work: () => void sender.send("react"), delay: 100 });
 * scheduler.run();
 * assertEquals(heard, ["re@50", "react@140"]);
 * ```
 */
export function debounce<T, R>(
	self: Receiver<T, R>,
	options: DebounceOptions,
): Receiver<T, R> {
	const { delay, scheduler } = options;
	return lift<T, T, R>({
		source: self,
		closed: getStructParams(self).closed,
		step: ({ node }) => {
			let pending: Option<T> = None();
			let cancel: Cancel = () => false;
			const flush = (): void => {
				const waiting = pending;
				pending = None();
				match(waiting)({
					Some: (value) => {
						node.deliver(Next(value));
					},
					None: () => undefined,
				});
			};
			return {
				observer: (signal) => {
					cancel();
					match(signal)({
						Next: (value) => {
							pending = Some(value);
							cancel = scheduler.schedule({ work: flush, delay });
						},
						Ended: (outcome) => {
							if (isPanicked(outcome) || isErrEnd(outcome)) {
								pending = None();
							} else {
								flush();
							}
							node.deliver(signal);
						},
					});
				},
				release: () => {
					cancel();
				},
			};
		},
	});
}

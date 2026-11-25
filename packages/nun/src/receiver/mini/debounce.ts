/**
 * Time: `debounce`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Cancel, Scheduler } from "@/src/scheduler/scheduler.ts";
import { Next } from "@/src/signal/mini/core.ts";
import type { Receiver } from "./core.ts";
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
 * On `Done` or `Closed`, a value still waiting is passed on first, then
 * the terminal. On `Failed` or `Panicked`, a waiting value is dropped and
 * the terminal passes at once. Closing the receiver cancels the wait.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The source
 * @param options The quiet time, and the scheduler to wait on
 * @returns A receiver of the values that survived the wait
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun/channel";
 * import { debounce, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { VirtualScheduler } from "@sekhmet/nun/scheduler";
 * import { isNext, unwrapNext } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const scheduler = new VirtualScheduler();
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * subscribe(debounce(receiver, { delay: 40, scheduler }), (signal) => {
 * 	if (isNext(signal)) heard.push(`${unwrapNext(signal)}@${scheduler.now()}`);
 * });
 *
 * scheduler.schedule({ work: () => void sender.send("r"), delay: 0 });
 * scheduler.schedule({ work: () => void sender.send("re"), delay: 10 });
 * scheduler.schedule({ work: () => void sender.send("react"), delay: 100 });
 * scheduler.run();
 * assertEquals(heard, ["re@50", "react@140"]);
 * ```
 */
export function debounce<T, E>(
	self: Receiver<T, E>,
	options: DebounceOptions,
): Receiver<T, E> {
	const { delay, scheduler } = options;
	return lift<T, T, E>({
		source: self,
		step: (node) => {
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
						Done: () => {
							flush();
							node.deliver(signal);
						},
						Closed: () => {
							flush();
							node.deliver(signal);
						},
						Failed: () => {
							pending = None();
							node.deliver(signal);
						},
						Panicked: () => {
							pending = None();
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

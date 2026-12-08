/**
 * `@sekhmet/nun`: synchronous push streams inside one realm.
 *
 * - **One node, many narrow views.** A kernel node holds its observers and
 *   delivers to them synchronously, in order, through a trampoline. Nobody
 *   holds the node: `channel` hands out a `Sender`, which only sends, and a
 *   `Receiver`, which only receives.
 * - **Signals in-band.** A subscriber hears a `Signal`: `Next(value)`, then
 *   at most one terminal, `Done()`, `Failed(error)`, `Closed({ by })` or
 *   `Panicked(payload)` (a bug upstream threw), and matches it exhaustively.
 * - **Lifetimes.** Each sender, receiver and subscription is its own
 *   `@sekhmet/lifetime` `Lifetime`, owned by nothing; `close()` is
 *   idempotent, and a subscription's status is queryable at any time.
 * - **Combinators on the receiver**: `map`, `filter`, `merge`, `debounce`,
 *   `let`, and the userland envelope helpers `stamp` and `unwrap`.
 * - **Time passed in.** A `Scheduler` is always an argument: the real one,
 *   or a `VirtualScheduler` whose `run()` plays a timeline synchronously.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { channel, VirtualScheduler } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const scheduler = new VirtualScheduler();
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * receiver
 * 	.filter((text) => text.length >= 2)
 * 	.debounce({ delay: 40, scheduler })
 * 	.subscribe((signal) => {
 * 		heard.push(match(signal)({
 * 			Next: (text) => `${text}@${scheduler.now()}`,
 * 			Done: () => "done",
 * 			Failed: () => "failed",
 * 			Closed: ({ by }) => `closed by ${by}`,
 * 			Panicked: () => "panicked",
 * 		}));
 * 	});
 *
 * ["r", "re", "rea"].forEach((text, i) => {
 * 	scheduler.schedule({ work: () => void sender.send(text), delay: i * 10 });
 * });
 * scheduler.schedule({ work: () => sender.close(), delay: 100 });
 * scheduler.run();
 * assertEquals(heard, ["rea@60", "closed by sender"]);
 * ```
 *
 * @module
 */

export * from "./src/channel/mod.ts";
export * from "./src/receiver/main/mod.ts";
export * from "./src/scheduler/mod.ts";
export * from "./src/sender/mod.ts";
export * from "./src/signal/main/mod.ts";
export * from "./src/status/main/mod.ts";
export * from "./src/subscription/mod.ts";

/**
 * Time, always passed in: the `Scheduler` interface (`now` and a cancelable
 * `schedule`), `realScheduler()` on the runtime's timers, and the
 * `VirtualScheduler`, whose `run()` drains a whole timeline synchronously.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { VirtualScheduler } from "@sekhmet/nun/scheduler";
 *
 * const scheduler = new VirtualScheduler();
 * const heard: number[] = [];
 * scheduler.schedule({ work: () => void heard.push(scheduler.now()), delay: 40 });
 * scheduler.run();
 * assertEquals(heard, [40]);
 * ```
 *
 * @module
 */

export * from "./scheduler.ts";

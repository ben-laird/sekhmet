/**
 * Time, always passed in: the `Scheduler` interface (`now` and a cancelable
 * `schedule`), `realScheduler()` on the runtime's timers, and the
 * `VirtualScheduler`, whose clock a test drives: `run()` and `advanceBy(ms)`
 * synchronously, `runAsync()` and `advanceByAsync(ms)` letting `await`
 * continuations run between timers.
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

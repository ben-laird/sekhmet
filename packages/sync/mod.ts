/**
 * `@sekhmet/sync`: concurrency primitives on `@sekhmet/lifetime`, where
 * every guard is a `Lifetime`, so `using` gives it back, even on a panic.
 *
 * - **{@linkcode Semaphore}:** `n` permits and a FIFO-fair wait queue.
 *   `acquire` returns a `Vow` of an {@linkcode Acquisition}, `Acquired`
 *   or `Cancelled` through an optional `DispatchSignal`; `tryAcquire`
 *   returns an `Option`.
 * - **{@linkcode Pool}:** lifetime `Resource`s started lazily up to a max
 *   size and reused when idle. `checkout` returns a `Vow` of a
 *   {@linkcode Checkout}: `CheckedOut`, `Cancelled`, `Refused` once the
 *   pool's lifetime is ending, or `Panicked` when starting a resource
 *   panicked.
 *
 * The enums' constructors and free functions live on
 * `@sekhmet/sync/acquisition` and `@sekhmet/sync/checkout` (and their
 * `mini` forms); this root hands out the main classes.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Semaphore } from "@sekhmet/sync";
 * import { wait } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const semaphore = new Semaphore({
 * 	permits: 1,
 * 	panics: definePanicRuntime(),
 * 	disposeCause: "released",
 * });
 * const order: string[] = [];
 * const task = async (name: string) => {
 * 	using _permit = (await wait(semaphore.acquire())).unwrapAcquired();
 * 	order.push(`${name} in`);
 * 	await Promise.resolve();
 * 	order.push(`${name} out`);
 * };
 *
 * await Promise.all([task("a"), task("b")]);
 * assertEquals(order, ["a in", "a out", "b in", "b out"]);
 * ```
 *
 * @module
 */

export {
	Acquisition,
	type AcquisitionVariants,
} from "./src/acquisition/main/mod.ts";
export { Checkout, type CheckoutVariants } from "./src/checkout/main/mod.ts";
export type { Permit } from "./src/permit.ts";
export { Pool } from "./src/pool.ts";
export { Semaphore } from "./src/semaphore.ts";

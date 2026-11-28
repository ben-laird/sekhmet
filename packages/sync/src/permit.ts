/**
 * The {@linkcode Permit} type: a semaphore's permit guard.
 *
 * @module
 */

import type { Lifetime } from "@sekhmet/lifetime";

/**
 * One of a semaphore's permits, held as a {@linkcode Lifetime}: ending it,
 * by `end(cause)` or by `using`, gives the permit back and wakes the next
 * waiter. It holds no value; what matters is that it is alive.
 *
 * @template C The cause the permit ends with, the semaphore's cause type
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { type Permit, Semaphore } from "@sekhmet/sync";
 * import { assertEquals } from "@std/assert";
 *
 * const semaphore = new Semaphore({
 * 	permits: 1,
 * 	panics: definePanicRuntime(),
 * 	disposeCause: "released",
 * });
 * {
 * 	using permit: Permit<string> = semaphore.tryAcquire().unwrap();
 * 	assertEquals(semaphore.available(), 0);
 * }
 * assertEquals(semaphore.available(), 1);
 * ```
 */
export type Permit<C> = Lifetime<undefined, C>;

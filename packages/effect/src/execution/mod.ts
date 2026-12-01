/**
 * Fiber execution: {@linkcode fork} starts an effect on a new fiber within a
 * `Runtime`, and the fiber is driven step by step on the runtime's scheduler.
 * It hands out a main `Fiber`, and is the `fork` of `@sekhmet/effect/fiber`.
 * This entrypoint has no mini path: `@sekhmet/effect/fiber/mini` has the mini
 * `fork`.
 *
 * @module
 */

export { fork } from "../fiber/main/mod.ts";

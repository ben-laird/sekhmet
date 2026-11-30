/**
 * Tree-shakable mini exports for the fiber module.
 *
 * @module
 */

export { joinEffect } from "../../concurrency/concurrency.ts";
export { fork } from "../../execution/mod.ts";
export type { FiberParams, Finalizer } from "./fiber.ts";
export { cancel, Fiber, join } from "./fiber.ts";

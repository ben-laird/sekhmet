/**
 * Top-level re-export for @sekhmet/effect package.
 *
 * `Failed` (`EffectError` and `FiberError`) and `Running` (`FiberState` and
 * `SchedulerState`) name a constructor in two features, so the root exports
 * neither: import each from its own subpath, such as
 * `@sekhmet/effect/effect-error` or `@sekhmet/effect/fiber-state`.
 *
 * @module
 */

export * from "./src/concurrency/mod.ts";
export * from "./src/continuation/main/mod.ts";
export * from "./src/effect/main/mod.ts";
export type { EffectErrorVariants } from "./src/effect-error/main/mod.ts";
export { EffectError, ExceptionOccurred } from "./src/effect-error/main/mod.ts";
export * from "./src/execution/mod.ts";
export * from "./src/fiber/main/mod.ts";
// Both execution (mini) and fiber/main export `fork`; the barrel is main.
export { fork } from "./src/fiber/main/mod.ts";
export type {
	FiberErrorVariants,
	FiberResult,
} from "./src/fiber-error/main/mod.ts";
export {
	Cancelled,
	FiberError,
	Panicked,
} from "./src/fiber-error/main/mod.ts";
export type {
	FiberStateVariants,
	QueuedFiberState,
	RunningFiberState,
	SuspendedFiberState,
} from "./src/fiber-state/main/mod.ts";
export {
	Complete,
	FiberState,
	Queued,
	Suspended,
} from "./src/fiber-state/main/mod.ts";
export * from "./src/runtime/mod.ts";
export * from "./src/scheduler/mod.ts";
export type { SchedulerStateVariants } from "./src/scheduler-state/main/mod.ts";
export {
	Idle,
	Scheduled,
	SchedulerState,
} from "./src/scheduler-state/main/mod.ts";

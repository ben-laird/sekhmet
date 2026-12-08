/**
 * Tree-shakable `JobEvent`: one thing that happened in a run, passed to
 * `runJobs`'s `onEvent`, each naming its job; for method chaining, import
 * `@sekhmet/job/event` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone } from "@sekhmet/enum/option/mini";
 * import { isStepFailed, job, StepFailed, started } from "@sekhmet/job/event/mini";
 *
 * const event = StepFailed({ job: "build", step: "compile", error: "exit 1" });
 *
 * assertEquals(isStepFailed(event), true);
 * assertEquals(job(event), "build");
 * assertEquals(isNone(started(event)), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";

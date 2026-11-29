/**
 * Tree-shakable `FailureMode`: `FailedOpen(details)` or `FailedClosed(details)`,
 * the decision a guard makes when it fails. Every operation is a free
 * function taking the failure mode first; for method chaining, import
 * `@sekhmet/enum/failure-mode` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type FailureMode, FailedClosed, FailedOpen, failureMode } from "@sekhmet/enum/failure-mode/mini";
 *
 * const policy = (critical: boolean): FailureMode<string, number> =>
 * 	critical ? FailedClosed(503) : FailedOpen("stale cache");
 *
 * const answer = failureMode(policy(true), {
 * 	onOpen: (source) => `served from ${source}`,
 * 	onClosed: (status) => `refused with ${status}`,
 * });
 * assertEquals(answer, "refused with 503");
 * ```
 *
 * @module
 */

export * from "./convert.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./transform.ts";
export * from "./unwrap.ts";

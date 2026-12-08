/**
 * Tree-shakable `GraphError`: why the jobs reachable from a run's roots
 * don't form a graph, `DuplicateName`, `DuplicateKey`,
 * `UndeclaredGuardRead` or `Cycle`; for method chaining, import
 * `@sekhmet/job/graph-error` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cycle, isCycle, unwrapCycle } from "@sekhmet/job/graph-error/mini";
 *
 * const error = Cycle(["a", "b", "a"]);
 *
 * assertEquals(isCycle(error), true);
 * assertEquals(unwrapCycle(error).path, ["a", "b", "a"]);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";

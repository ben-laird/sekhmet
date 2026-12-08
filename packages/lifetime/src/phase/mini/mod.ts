/**
 * Mini entrypoint for `@sekhmet/lifetime/phase`: the tree-shakable
 * {@linkcode Phase} enum, its `Alive`, `Ending` and `Ended` constructors,
 * its predicates, accessors and unwraps as functions, its
 * {@linkcode EndFailure}, and the {@linkcode EndReport} `Ended` holds (a
 * type alias over the main `Result`, which is what a lifetime hands out). A
 * lifetime hands out the main `Phase` (`@sekhmet/lifetime/phase`), generated
 * from this one; it extends this `Phase`, so it works with every mini
 * function too.
 *
 * @example
 * ```ts
 * import { Alive, isAlive, unwrapAlive } from "@sekhmet/lifetime/phase/mini";
 * import { assert, assertEquals } from "@std/assert";
 *
 * const alive = Alive<number, string>(5432);
 * assert(isAlive(alive));
 * assertEquals(unwrapAlive(alive), 5432);
 * ```
 *
 * @module
 */

export type { EndReport } from "../../end-report.ts";
export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";

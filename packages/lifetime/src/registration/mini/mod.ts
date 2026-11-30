/**
 * Mini entrypoint for `@sekhmet/lifetime/registration`: the tree-shakable
 * {@linkcode Registration} enum, its `Registered`, `DuringEnd` and
 * `AfterEnd` constructors, and its predicates, accessors and unwraps as
 * functions. `defer` hands out the main `Registration`
 * (`@sekhmet/lifetime/registration`), generated from this one; it extends
 * this `Registration`, so it works with every mini function too.
 *
 * @example
 * ```ts
 * import { DuringEnd, isDuringEnd } from "@sekhmet/lifetime/registration/mini";
 * import { assert } from "@std/assert";
 *
 * assert(isDuringEnd(DuringEnd()));
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";

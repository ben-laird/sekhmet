/**
 * Mini entrypoint for `@sekhmet/lifetime/setup-end`: the tree-shakable
 * {@linkcode SetupEnd} enum, its `Ended` and `InitPanicked` constructors,
 * and its predicates, accessors and unwraps as functions. A resource's
 * `init` receives a setup lifetime ending with the main `SetupEnd`
 * (`@sekhmet/lifetime/setup-end`), generated from this one; it extends this
 * `SetupEnd`, so it works with every mini function too.
 *
 * @example
 * ```ts
 * import { Ended, unwrapEnded } from "@sekhmet/lifetime/setup-end/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(unwrapEnded(Ended("done")), "done");
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";

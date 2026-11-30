/**
 * Mini entrypoint for `@sekhmet/lifetime/adoption`: the tree-shakable
 * {@linkcode Adoption} enum, its `Adopted`, `AlreadyOwned`, `WouldCycle`,
 * `ChildEnded` and `ParentEnded` constructors, and its predicates as
 * functions. `adopt` hands out the main `Adoption`
 * (`@sekhmet/lifetime/adoption`), generated from this one; it extends this
 * `Adoption`, so it works with every mini function too.
 *
 * @example
 * ```ts
 * import {
 * 	Adopted,
 * 	isAdopted,
 * 	isParentEnded,
 * } from "@sekhmet/lifetime/adoption/mini";
 * import { assert } from "@std/assert";
 *
 * assert(isAdopted(Adopted()));
 * assert(!isParentEnded(Adopted()));
 * ```
 *
 * @module
 */

export * from "./core.ts";
export * from "./predicates.ts";

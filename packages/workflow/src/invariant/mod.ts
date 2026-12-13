/**
 * Invariant checks: `invariant` asserts a condition and `invariantEqual` two
 * equal values, while `defined` and `satisfies` return a value narrowed to
 * what the program relies on. Each panics as `Panic (workflow/Invariant)` when the
 * program is wrong, with one info record and info accessor for all of them.
 *
 * @module
 */

export * from "./defined.ts";
export * from "./invariant.ts";
export * from "./invariant-equal.ts";
export * from "./satisfies.ts";

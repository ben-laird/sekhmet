/**
 * `Memo`, the private state behind `once`: `Unset()`, `Value(value)` or
 * `Poisoned(payload)`, with its predicates, accessors and unwraps. A
 * private enum takes the mini shape only, with no generated main.
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";

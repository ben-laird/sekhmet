/**
 * Mini entrypoint for `@sekhmet/lifetime/phase`: the tree-shakable
 * {@linkcode Phase} enum and its {@linkcode EndFailure}, and the
 * {@linkcode EndReport} `Ended` holds (a type alias over the main
 * `Result`, which is what a lifetime hands out). A lifetime hands
 * out the main `Phase` (`@sekhmet/lifetime/phase`, and the package root),
 * generated from this one; it extends this `Phase`, so it works with every
 * mini function too.
 *
 * @example
 * ```ts
 * import { isolate } from "@sekhmet/enum/core/mini";
 * import { Phase } from "@sekhmet/lifetime/phase/mini";
 * import { assert } from "@std/assert";
 *
 * const alive = new Phase<number, string>("Alive", 5432);
 * assert(isolate(alive, "Alive"));
 * ```
 *
 * @module
 */

export type { EndReport } from "../../end-report.ts";
export { type EndFailure, Phase, type PhaseVariants } from "./phase.ts";

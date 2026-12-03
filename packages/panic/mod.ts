/**
 * Rust-style panics for TypeScript: a structured `Panic` for broken
 * invariants, and a panic runtime that splits reporting (the panic hook) from
 * recovery (`catchUnwind`), with no global state.
 *
 * Each Rust `std::panic` item maps to a counterpart here:
 *
 * | Rust (`std::panic`) | `@sekhmet/panic`                                   |
 * | ------------------- | -------------------------------------------------- |
 * | `panic!`            | `panic(source)` / `panicWithoutCause(source)`      |
 * | `set_hook`          | `runtime.setHook(hook)`                            |
 * | `take_hook`         | `runtime.takeHook()` (restores `defaultPanicHook`) |
 * | `PanicHookInfo`     | `PanicHookInfo` (`payload`, `stack`)               |
 * | `catch_unwind`      | `runtime.catchUnwind(fn)`, a `Vow` of an `Outcome` |
 * | `thread::Result`    | `Outcome` (`@sekhmet/panic/outcome`)               |
 * | `resume_unwind`     | `runtime.resumeUnwind(payload)`                    |
 * | `Box<dyn Any>`      | `unknown`                                          |
 *
 * `Panic`, `panic` and `panicWithoutCause` are `@sekhmet/primordials/panic`'s,
 * re-exported, as `panic!` is `core`'s in Rust: primordials can panic, and
 * this package handles panics.
 *
 * Two behaviors differ. With no global hook, the hook runs at a runtime's
 * boundary rather than at the throw, once per runtime. With no portable abort
 * in JavaScript, a hook that throws makes the boundary throw a
 * `Panic (panic/PanicHookFailure)` instead of aborting the process.
 *
 * This is the main API: its runtime's `catchUnwind` settles a main,
 * method-chaining `Vow` (from `@sekhmet/vow`) of a main `Outcome` (from
 * `@sekhmet/panic/outcome`). The tree-shakable mini forms, whose runtime
 * settles mini values, are at `@sekhmet/panic/mini`. A main runtime passes
 * wherever a mini one is expected.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Ok } from "@sekhmet/panic/outcome";
 * import { assertEquals } from "@std/assert";
 *
 * const main = (): number => 42;
 *
 * const runtime = definePanicRuntime();
 * // Sync work settles the boundary's vow before catchUnwind returns
 * const result = runtime.catchUnwind(main).poll().expectReady("main is sync");
 *
 * assertEquals(result, Ok(42));
 * ```
 *
 * @module
 */

export * from "./src/main/mod.ts";

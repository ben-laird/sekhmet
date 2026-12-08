/**
 * The `Outcome` class and its `Ok` and `Panicked` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini/core";

/**
 * Creates an `Outcome` of work that returned without panicking, holding what
 * it returned.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload (defaults to never since Ok never holds one)
 * @param value What the work returned
 * @returns An Outcome in the Ok variant holding the value
 *
 * @example
 * ```ts
 * import { Ok, type Outcome } from "@sekhmet/panic/outcome/mini";
 *
 * const returned = Ok(42);
 * const widened: Outcome<number> = Ok<number, unknown>(42);
 * ```
 */
export function Ok<T = unknown, P = never>(value: T): Outcome<T, P> {
	return new Outcome<T, P>("Ok", value);
}

/**
 * Creates an `Outcome` holding a panic: the payload a panic boundary caught
 * when the work threw.
 *
 * @template T The type of the returned value (defaults to never since Panicked never holds one)
 * @template P The type of the panic payload
 * @param payload What the work panicked with; from a boundary, a `Panic`
 * @returns An Outcome in the Panicked variant holding the payload
 *
 * @example
 * ```ts
 * import { type Outcome, Panicked } from "@sekhmet/panic/outcome/mini";
 *
 * const bug = Panicked(new TypeError("x is undefined"));
 * const widened: Outcome<number> = Panicked<number>("thrown");
 * ```
 */
export function Panicked<T = never, P = unknown>(payload: P): Outcome<T, P> {
	return new Outcome<T, P>("Panicked", payload);
}

/**
 * The variant structure of an Outcome: `Ok` holds a `T` and `Panicked` a
 * `P`.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 */
type Variants<T, P> = Split<{
	Ok: [value: T];
	Panicked: [payload: P];
}>;

/**
 * The variant structure of an Outcome, for advanced type manipulations.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 */
export type { Variants as OutcomeVariants };

/**
 * What came of running work inside a panic boundary: `Ok(T)`, what it
 * returned, or `Panicked(P)`, the payload it threw. `Ok` means "returned
 * without panicking", as in Rust's `catch_unwind`, not "succeeded".
 *
 * The rule: user code returns a `Result`, and a panic boundary returns an
 * `Outcome`. Work that can fail returns a `Result`, so a boundary around it
 * returns an `Outcome<Result<T, E>, P>`, and work that can't fail no longer
 * carries a dead error arm. The two failure channels stay apart: the
 * ordinary combinators (`map`, `andThen`, `andThenOk`, …) pass a `Panicked`
 * through untouched, and `unwrap` resumes it (throws the payload again), so
 * handling an expected error in the inner `Result` can never swallow a bug.
 * Only the panic-channel functions see a panic: `isPanicked`,
 * `isPanickedAnd`, `mapPanicked`, `inspectPanicked`, `panicked`, `recover`
 * and `resume`.
 *
 * `P` is the payload, `unknown` by default. A boundary's is always a `Panic`
 * (a foreign throw's wrapper holds the value as its `cause`), but one you
 * build can hold anything. Narrow it with `isPanickedAnd`.
 *
 * Prior art: Rust's `std::thread::Result<T>` from `catch_unwind`, and
 * `JoinHandle::join`, which returns `thread::Result<Result<T, E>>` for a
 * fallible thread.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Err, Ok as ResultOk, type Result } from "@sekhmet/enum/result/mini";
 * import { Ok, type Outcome, Panicked } from "@sekhmet/panic/outcome/mini";
 *
 * const describe = (outcome: Outcome<Result<number, string>>): string => {
 *   return match(outcome)({
 *     Ok: (result) => {
 *       return match(result)({
 *         Ok: (value) => `got ${value}`,
 *         Err: (error) => `failed: ${error}`,
 *       });
 *     },
 *     Panicked: (payload) => `bug: ${String(payload)}`,
 *   });
 * };
 *
 * assertEquals(describe(Ok(ResultOk(1))), "got 1");
 * assertEquals(describe(Ok(Err("not found"))), "failed: not found");
 * assertEquals(describe(Panicked("boom")), "bug: boom");
 * ```
 */
export class Outcome<out T, out P = unknown> extends Enum<Variants<T, P>> {}

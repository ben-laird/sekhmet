/**
 * Bridging outcomes and results: the receiver-constrained `intoInner` (no
 * panic channel left) and `panicResult`, which reads the panic channel as a
 * `Result`'s error for interop.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini/core";
import type { Outcome } from "./core.ts";
import { resume } from "./panic.ts";

/**
 * Returns the value of an Outcome that cannot hold a panic. Its type rules
 * out a `Panicked`, so a receiver whose payload type is not `never` is a type
 * error, and the call can't throw.
 *
 * @template T The type of the returned value
 * @param self An Outcome whose payload type is never
 * @returns The Ok value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, intoInner } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(intoInner(Ok(1)), 1);
 * ```
 */
export function intoInner<T>(self: Outcome<T, never>): T {
	return resume(self);
}

/**
 * Converts an Outcome to a Result whose error is the panic payload, the
 * shape of Rust's `thread::Result`. For fallible work, an
 * `Outcome<Result<T, E>, P>`, it gives a `Result<Result<T, E>, P>`. Keep it
 * for interop: the outer `Result`'s combinators read a panic as an expected
 * error.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to convert
 * @returns Ok of the value, or Err of the panic payload
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrapErr } from "@sekhmet/enum/result/mini";
 * import { type Outcome, Panicked, panicResult } from "@sekhmet/panic/outcome/mini";
 *
 * const caught: Outcome<number> = Panicked("boom");
 *
 * assertEquals(unwrapErr(panicResult(caught)), "boom");
 * ```
 */
export function panicResult<T, P>(self: Outcome<T, P>): Result<T, P> {
	return match(self)({
		Ok: (value) => Ok<T, P>(value),
		Panicked: (payload) => Err<T, P>(payload),
	});
}

/**
 * Getting the value out of an outcome: `unwrap` returns the Ok value and
 * resumes a `Panicked`: it throws the payload again, unchanged. There is no
 * fallback form: falling back from a panic is `recover`'s job alone.
 *
 * @module
 */

import type { Outcome } from "./core.ts";
import { resume } from "./panic.ts";

/**
 * Returns the Ok value. A `Panicked` is resumed: its payload is thrown
 * again, unchanged. For fallible work the value is a `Result`, so a fallback
 * for an expected error goes on it: `unwrapOr(unwrap(outcome), fallback)`
 * rethrows a bug and falls back only from the `Err`.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to unwrap
 * @returns The Ok value
 * @throws The panic payload, unchanged, if the Outcome is Panicked
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Err, type Result, unwrapOr } from "@sekhmet/enum/result/mini";
 * import { Ok, type Outcome, Panicked, unwrap } from "@sekhmet/panic/outcome/mini";
 *
 * const failed: Outcome<Result<number, string>> = Ok(Err("not found"));
 *
 * assertEquals(unwrap(Ok(42)), 42);
 * assertEquals(unwrapOr(unwrap(failed), 0), 0);
 * assertThrows(() => unwrap(Panicked(new RangeError("too big"))), RangeError, "too big");
 * ```
 */
export function unwrap<T, P>(self: Outcome<T, P>): T {
	return resume(self);
}

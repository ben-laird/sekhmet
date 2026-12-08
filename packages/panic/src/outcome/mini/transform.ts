/**
 * Transforming an outcome: `map` and `inspect`. Each passes a `Panicked`
 * through untouched.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { inspectIsolated } from "@sekhmet/enum/core/mini/isolate";
import { Ok, type Outcome, Panicked } from "./core.ts";

/**
 * Maps an Outcome's Ok value by applying a function to it. A `Panicked`
 * passes through unchanged. For fallible work, the value is a `Result`:
 * reach through to it to change its error, `map(o, (r) => mapErr(r, f))`.
 *
 * @template T The type of the original value
 * @template P The type of the panic payload
 * @template U The type of the mapped value
 * @param self The Outcome to map
 * @param mapping A function that transforms the Ok value
 * @returns The Outcome with its value mapped if Ok, otherwise unchanged
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, type Outcome, Panicked, map } from "@sekhmet/panic/outcome/mini";
 *
 * const bug: Outcome<number> = Panicked("boom");
 *
 * assertEquals(map(Ok(5), (n) => n * 2), Ok(10));
 * assertEquals(map(bug, (n) => n * 2), Panicked("boom"));
 * ```
 */
export function map<T, P, U>(
	self: Outcome<T, P>,
	mapping: (value: T) => U,
): Outcome<U, P> {
	return match(self)({
		Ok: (value) => Ok<U, P>(mapping(value)),
		Panicked: (payload) => Panicked<U, P>(payload),
	});
}

/**
 * Calls a function with the Ok value, if Ok, and returns the Outcome itself,
 * so calls chain.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to inspect
 * @param inspector A function that receives the Ok value
 * @returns `self`, unchanged
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, type Outcome, Panicked, inspect } from "@sekhmet/panic/outcome/mini";
 *
 * const seen: number[] = [];
 * const bug: Outcome<number> = Panicked("boom");
 *
 * assertEquals(inspect(Ok(42), (n) => seen.push(n)), Ok(42));
 * inspect(bug, (n) => seen.push(n)); // does nothing
 * assertEquals(seen, [42]);
 * ```
 */
export function inspect<T, P>(
	self: Outcome<T, P>,
	inspector: (value: T) => void,
): Outcome<T, P> {
	inspectIsolated(self, "Ok", inspector);

	return self;
}

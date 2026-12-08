/**
 * Testing an outcome: `isOk`, `isOkAnd`, `isPanicked` and `isPanickedAnd`.
 *
 * @module
 */

import type { Enum, Isolate } from "@sekhmet/enum/core/mini/core";
import { isolate, isolateAnd } from "@sekhmet/enum/core/mini/isolate";
import type { Outcome, OutcomeVariants } from "./core.ts";

/**
 * Checks if an Outcome is in the Ok variant: the work returned without
 * panicking.
 *
 * Narrows both the variant and the type parameters: the Outcome becomes its
 * Ok variant, so its value can be read directly, and an `Outcome<T, never>`,
 * which fits an Outcome with any payload type.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to check
 * @returns true if the Outcome is Ok, false otherwise
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { Ok, type Outcome, Panicked, isOk } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(isOk(Ok(42)), true);
 * assertEquals(isOk(Panicked("boom")), false);
 *
 * const outcome: Outcome<number> = Ok(42);
 * if (isOk(outcome)) {
 *   const value: number = union(outcome); // the variant: outcome is Ok
 *   const other: Outcome<number, Error> = outcome; // an Outcome<number, never>
 *   assertEquals(value, 42);
 *   assertEquals(other, outcome);
 * }
 * ```
 */
export function isOk<T, P>(
	self: Outcome<T, P>,
): self is Enum<Isolate<OutcomeVariants<T, P>, "Ok">> & Outcome<T, never> {
	return isolate(self, "Ok");
}

/**
 * Checks if an Outcome is Ok and its value satisfies a predicate.
 *
 * A type guard that narrows both the variant and the type parameters: the
 * Outcome becomes its Ok variant and an `Outcome<U, never>`, where `U` is
 * the type a type-guard predicate guards (or `T` for a boolean predicate).
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @template U The narrowed type when the predicate is a type guard
 * @param self The Outcome to check
 * @param predicate A function that tests the Ok value (may be a type guard)
 * @returns true if the Outcome is Ok and the predicate returns true, false otherwise
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, Panicked, isOkAnd } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(isOkAnd(Ok(42), (n) => n > 40), true);
 * assertEquals(isOkAnd(Ok(7), (n) => n > 40), false);
 * assertEquals(isOkAnd(Panicked<number>("boom"), (n) => n > 40), false);
 * ```
 */
export function isOkAnd<T, P, U extends T>(
	self: Outcome<T, P>,
	predicate: ((value: T) => value is U) | ((value: T) => boolean),
): self is Enum<Isolate<OutcomeVariants<U, P>, "Ok">> & Outcome<U, never> {
	return isolateAnd(self, "Ok", predicate);
}

/**
 * Checks if an Outcome is in the Panicked variant: the work threw.
 *
 * Narrows both the variant and the type parameters: the Outcome becomes its
 * Panicked variant, so its payload can be read directly, and an
 * `Outcome<never, P>`.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to check
 * @returns true if the Outcome is Panicked, false otherwise
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { Ok, type Outcome, Panicked, isPanicked } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(isPanicked(Panicked("boom")), true);
 * assertEquals(isPanicked(Ok(1)), false);
 *
 * const outcome: Outcome<number> = Panicked("boom");
 * if (isPanicked(outcome)) {
 *   const payload: unknown = union(outcome); // the variant: outcome is Panicked
 *   assertEquals(payload, "boom");
 * }
 * ```
 */
export function isPanicked<T, P>(
	self: Outcome<T, P>,
): self is Enum<Isolate<OutcomeVariants<T, P>, "Panicked">> &
	Outcome<never, P> {
	return isolate(self, "Panicked");
}

/**
 * Checks if an Outcome is Panicked and its payload satisfies a predicate.
 * With a type-guard predicate it is how a payload is narrowed: there is no
 * separate downcast.
 *
 * A type guard that narrows both the variant and the type parameters: the
 * Outcome becomes its Panicked variant and an `Outcome<never, Q>`, which
 * fits `Outcome<T, Q>`, where `Q` is the type a type-guard predicate guards
 * (or `P` for a boolean predicate).
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @template Q The narrowed payload type when the predicate is a type guard
 * @param self The Outcome to check
 * @param predicate A function that tests the payload (may be a type guard)
 * @returns true if the Outcome is Panicked and the predicate returns true, false otherwise
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { type Outcome, Panicked, isPanickedAnd } from "@sekhmet/panic/outcome/mini";
 *
 * const outcome: Outcome<number> = Panicked(
 *   new Panic({ message: "bad state", cause: null }),
 * );
 *
 * if (isPanickedAnd(outcome, (p): p is Panic<unknown> => p instanceof Panic)) {
 *   const narrowed: Outcome<number, Panic<unknown>> = outcome;
 *   assertEquals(narrowed, outcome);
 * }
 * const text: Outcome<number> = Panicked("text");
 * assertEquals(isPanickedAnd(text, (p) => p instanceof Panic), false);
 * ```
 */
export function isPanickedAnd<T, P, Q extends P>(
	self: Outcome<T, P>,
	predicate: ((payload: P) => payload is Q) | ((payload: P) => boolean),
): self is Enum<Isolate<OutcomeVariants<T, Q>, "Panicked">> &
	Outcome<never, Q> {
	return isolateAnd(self, "Panicked", predicate);
}

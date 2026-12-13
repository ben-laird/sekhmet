/**
 * Testing an effect's end: `isDisposed`, `isPanicked` and `isPanickedAnd`.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { EffectEnd, EffectEndVariants } from "./core.ts";

/**
 * Checks whether the effect's lifetime ended.
 *
 * @param self The end to check
 * @returns Whether it is `Disposed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Disposed, isDisposed, Panicked } from "@sekhmet/atum/effect-end/mini";
 *
 * assertEquals(isDisposed(Disposed()), true);
 * assertEquals(isDisposed(Panicked(new Error("boom"))), false);
 * ```
 */
export function isDisposed(
	self: EffectEnd,
): self is Enum<Isolate<EffectEndVariants, "Disposed">> & EffectEnd {
	return isolate(self, "Disposed");
}

/**
 * Checks whether the effect's body panicked.
 *
 * @param self The end to check
 * @returns Whether it is `Panicked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Disposed, isPanicked, Panicked } from "@sekhmet/atum/effect-end/mini";
 *
 * assertEquals(isPanicked(Panicked(new Error("boom"))), true);
 * assertEquals(isPanicked(Disposed()), false);
 * ```
 */
export function isPanicked(
	self: EffectEnd,
): self is Enum<Isolate<EffectEndVariants, "Panicked">> & EffectEnd {
	return isolate(self, "Panicked");
}

/**
 * Checks whether the effect's body panicked, and the payload satisfies a
 * predicate.
 *
 * @param self The end to check
 * @param predicate Tests the payload
 * @returns Whether it is `Panicked` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isPanickedAnd, Panicked } from "@sekhmet/atum/effect-end/mini";
 *
 * const end = Panicked(new Error("boom"));
 * assertEquals(isPanickedAnd(end, (payload) => payload instanceof Error), true);
 * assertEquals(isPanickedAnd(end, (payload) => payload === "boom"), false);
 * ```
 */
export function isPanickedAnd(
	self: EffectEnd,
	predicate: (payload: unknown) => boolean,
): self is Enum<Isolate<EffectEndVariants, "Panicked">> & EffectEnd {
	return isolateAnd(self, "Panicked", predicate);
}

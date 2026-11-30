/**
 * Testing a vow's state synchronously: `isResolved`, `isResolvedAnd` and
 * `isPending`.
 *
 * `isResolved` and `isResolvedAnd` are type guards, shaped like Poll's
 * `isReady` and Option's `isSomeAnd`: a resolved vow never changes, so what
 * they narrow stays true. `isPending` returns a plain `boolean`, since a
 * pending vow can resolve at any time.
 *
 * @module
 */

import type { Enum, Isolate } from "@sekhmet/enum/core/mini/core";
import { isolate, isolateAnd } from "@sekhmet/enum/core/mini/isolate";
import type { Vow, VowVariants } from "./core.ts";

/**
 * Whether the vow has resolved.
 *
 * Narrows the variant, so its value can be read with `union`, and keeps the
 * vow a `Vow<T>`.
 *
 * @template T The type of the resolved value
 * @param self The vow to check
 * @returns `true` once the vow is `Resolved`
 *
 * @example
 * ```ts
 * import { union } from "@sekhmet/enum/core/mini";
 * import { isResolved, resolved, vowWithResolver } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const vow = resolved(42);
 * if (isResolved(vow)) {
 * 	const value: number = union(vow);
 * 	assertEquals(value, 42);
 * }
 *
 * assertEquals(isResolved(vowWithResolver<number>().vow), false);
 * ```
 */
export function isResolved<T>(
	self: Vow<T>,
): self is Enum<Isolate<VowVariants<T>, "Resolved">> & Vow<T> {
	return isolate(self, "Resolved");
}

/**
 * Whether the vow has resolved and its value satisfies the predicate.
 *
 * Reads the vow's current state, like {@linkcode isResolved}: a pending vow
 * gives `false` without calling the predicate. Supports both type guards
 * and boolean predicates.
 *
 * Narrows both the variant and the type parameter: the vow becomes its
 * `Resolved` variant and a `Vow<U>`, where `U` is the type a type-guard
 * predicate guards (or `T` for a boolean predicate).
 *
 * @template T The type of the resolved value
 * @template U The type the predicate narrows the value to
 * @param self The vow to check
 * @param predicate Tests the resolved value: a type guard or a boolean predicate
 * @returns `true` once the vow is `Resolved` with a value that passes
 *
 * @example
 * ```ts
 * import { union } from "@sekhmet/enum/core/mini";
 * import { isResolvedAnd, resolved, type Vow, vowWithResolver } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const isEven = (n: number) => n % 2 === 0;
 * assertEquals(isResolvedAnd(resolved(4), isEven), true);
 * assertEquals(isResolvedAnd(resolved(3), isEven), false);
 * assertEquals(isResolvedAnd(vowWithResolver<number>().vow, isEven), false);
 *
 * const vow: Vow<string | number> = resolved(42);
 * if (isResolvedAnd(vow, (v): v is number => typeof v === "number")) {
 * 	const value: number = union(vow);
 * 	assertEquals(value, 42);
 * }
 * ```
 */
export function isResolvedAnd<T, U extends T>(
	self: Vow<T>,
	predicate: ((value: T) => value is U) | ((value: T) => boolean),
): self is Enum<Isolate<VowVariants<U>, "Resolved">> & Vow<U> {
	return isolateAnd(self, "Resolved", predicate);
}

/**
 * Whether the vow is still waiting to resolve.
 *
 * Reads the vow's current state and doesn't narrow it: the vow can resolve
 * while code holds it as pending, so a match on it needs both arms.
 *
 * @template T The type of the resolved value
 * @param self The vow to check
 * @returns `true` while the vow is `Pending`
 *
 * @example
 * ```ts
 * import { isPending, vowWithResolver } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { vow, resolve } = vowWithResolver<string>();
 * assertEquals(isPending(vow), true);
 *
 * resolve("done");
 * assertEquals(isPending(vow), false);
 * ```
 */
export function isPending<T>(self: Vow<T>): boolean {
	return isolate(self, "Pending");
}

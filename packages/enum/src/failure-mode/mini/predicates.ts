/**
 * Testing a failure mode: `isFailedOpen`, `isFailedClosed` and their `…And`
 * forms.
 *
 * @module
 */

import type { Enum, Isolate } from "@/src/core/mini/core.ts";
import { isolate, isolateAnd } from "@/src/core/mini/isolate.ts";
import type { FailureMode, FailureModeVariants } from "./core.ts";

/**
 * Checks whether the guard failed open.
 *
 * Narrows the variant, so its details can be read directly, and the type
 * parameters: it becomes a `FailureMode<O, never>`.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode to check
 * @returns Whether it is `FailedOpen`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { type FailureMode, FailedOpen, isFailedOpen } from "@sekhmet/enum/failure-mode/mini";
 *
 * const mode: FailureMode<string, number> = FailedOpen("cached");
 * if (isFailedOpen(mode)) {
 * 	const details: string = union(mode);
 * 	assertEquals(details, "cached");
 * }
 * ```
 */
export function isFailedOpen<O, C>(
	self: FailureMode<O, C>,
): self is Enum<Isolate<FailureModeVariants<O, C>, "FailedOpen">> &
	FailureMode<O, never> {
	return isolate(self, "FailedOpen");
}

/**
 * Checks whether the guard failed open with details that satisfy
 * `predicate`: the form for a failure mode already narrowed to `FailedOpen`,
 * which returns a plain boolean so its false branch keeps its type (#104).
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode, already narrowed to `FailedOpen`
 * @param predicate Tests the details
 * @returns Whether the predicate holds
 *
 * @example
 * ```ts
 * import { assert, assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { FailedOpen, isFailedOpen, isFailedOpenAnd } from "@sekhmet/enum/failure-mode/mini";
 *
 * const mode = FailedOpen<string, number>("cached");
 * assert(isFailedOpen(mode));
 * if (!isFailedOpenAnd(mode, (details) => details === "live")) {
 * 	assertEquals(union(mode), "cached"); // still FailedOpen, not never
 * }
 * ```
 */
export function isFailedOpenAnd<O, C>(
	self: Enum<Isolate<FailureModeVariants<O, C>, "FailedOpen">> &
		FailureMode<O, C>,
	predicate: (details: O) => boolean,
): boolean;
/**
 * Checks whether the guard failed open with details that satisfy
 * `predicate`, narrowing the variant (and the details, for a type-guard
 * predicate) when it did: the form for a failure mode not yet narrowed.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @template P The narrowed details when the predicate is a type guard
 * @param self The failure mode to check
 * @param predicate Tests the details
 * @returns Whether it is `FailedOpen` and the predicate holds
 */
export function isFailedOpenAnd<O, C, P extends O>(
	self: FailureMode<O, C>,
	predicate: ((details: O) => details is P) | ((details: O) => boolean),
): self is Enum<Isolate<FailureModeVariants<P, C>, "FailedOpen">> &
	FailureMode<P, never>;
export function isFailedOpenAnd<O, C>(
	self: FailureMode<O, C>,
	predicate: (details: O) => boolean,
): boolean {
	return isolateAnd(self, "FailedOpen", predicate);
}

/**
 * Checks whether the guard failed closed.
 *
 * Narrows the variant, so its details can be read directly, and the type
 * parameters: it becomes a `FailureMode<never, C>`.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode to check
 * @returns Whether it is `FailedClosed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { type FailureMode, FailedClosed, isFailedClosed } from "@sekhmet/enum/failure-mode/mini";
 *
 * const mode: FailureMode<string, number> = FailedClosed(503);
 * if (isFailedClosed(mode)) {
 * 	const status: number = union(mode);
 * 	assertEquals(status, 503);
 * }
 * ```
 */
export function isFailedClosed<O, C>(
	self: FailureMode<O, C>,
): self is Enum<Isolate<FailureModeVariants<O, C>, "FailedClosed">> &
	FailureMode<never, C> {
	return isolate(self, "FailedClosed");
}

/**
 * Checks whether the guard failed closed with details that satisfy
 * `predicate`: the form for a failure mode already narrowed to `FailedClosed`,
 * which returns a plain boolean so its false branch keeps its type (#104).
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode, already narrowed to `FailedClosed`
 * @param predicate Tests the details
 * @returns Whether the predicate holds
 *
 * @example
 * ```ts
 * import { assert, assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { FailedClosed, isFailedClosed, isFailedClosedAnd } from "@sekhmet/enum/failure-mode/mini";
 *
 * const mode = FailedClosed<string, number>(503);
 * assert(isFailedClosed(mode));
 * if (!isFailedClosedAnd(mode, (status) => status === 429)) {
 * 	assertEquals(union(mode), 503); // still FailedClosed, not never
 * }
 * ```
 */
export function isFailedClosedAnd<O, C>(
	self: Enum<Isolate<FailureModeVariants<O, C>, "FailedClosed">> &
		FailureMode<O, C>,
	predicate: (details: C) => boolean,
): boolean;
/**
 * Checks whether the guard failed closed with details that satisfy
 * `predicate`, narrowing the variant (and the details, for a type-guard
 * predicate) when it did: the form for a failure mode not yet narrowed.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @template Q The narrowed details when the predicate is a type guard
 * @param self The failure mode to check
 * @param predicate Tests the details
 * @returns Whether it is `FailedClosed` and the predicate holds
 */
export function isFailedClosedAnd<O, C, Q extends C>(
	self: FailureMode<O, C>,
	predicate: ((details: C) => details is Q) | ((details: C) => boolean),
): self is Enum<Isolate<FailureModeVariants<O, Q>, "FailedClosed">> &
	FailureMode<never, Q>;
export function isFailedClosedAnd<O, C>(
	self: FailureMode<O, C>,
	predicate: (details: C) => boolean,
): boolean {
	return isolateAnd(self, "FailedClosed", predicate);
}

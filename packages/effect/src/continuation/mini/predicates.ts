/**
 * Testing a continuation: `isReady`, `isAsync`, `isDeferred` and
 * `isChained`, each payload kind with an `…And` form that also tests what it holds.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type {
	AsyncContinuation,
	ChainedContinuation,
	Continuation,
	ContinuationVariants,
	DeferredContinuation,
} from "./core.ts";

/**
 * Checks whether a continuation is `Ready`: the computation is done, with its value.
 *
 * Narrows the variant, so the value can be read directly.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @returns Whether it is `Ready`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Async, type AsyncContinuation, type Continuation, isReady, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const value: number = 42;
 * const start: AsyncContinuation<number> = () => undefined;
 *
 * const held: Continuation<number> = Ready(value);
 * const other: Continuation<number> = Async(start);
 *
 * assertEquals(isReady(held), true);
 * assertEquals(isReady(other), false);
 * ```
 */
export function isReady<T>(
	self: Continuation<T>,
): self is Enum<Isolate<ContinuationVariants<T>, "Ready">> & Continuation<T> {
	return isolate(self, "Ready");
}

/**
 * Checks whether a continuation is `Ready`, with the value satisfying a
 * predicate.
 *
 * On a continuation already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @param predicate Tests the value
 * @returns Whether it is `Ready` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type Continuation, isReadyAnd, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const value: number = 42;
 *
 * const held: Continuation<number> = Ready(value);
 *
 * assertEquals(isReadyAnd(held, (candidate) => candidate === value), true);
 * assertEquals(isReadyAnd(held, () => false), false);
 * ```
 */
export function isReadyAnd<T>(
	self: Enum<Isolate<ContinuationVariants<T>, "Ready">> & Continuation<T>,
	predicate: (value: T) => boolean,
): boolean;
/**
 * Checks whether a continuation is `Ready`, with the value satisfying a
 * predicate, narrowing the variant when it is: the form for a continuation
 * not yet narrowed to `Ready`.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @param predicate Tests the value
 * @returns Whether it is `Ready` and the predicate holds
 */
export function isReadyAnd<T>(
	self: Continuation<T>,
	predicate: (value: T) => boolean,
): self is Enum<Isolate<ContinuationVariants<T>, "Ready">> & Continuation<T>;
export function isReadyAnd<T>(
	self: Continuation<T>,
	predicate: (value: T) => boolean,
): boolean {
	return isolateAnd(self, "Ready", predicate);
}

/**
 * Checks whether a continuation is `Async`: the computation waits on async work, which resolves it with the next continuation.
 *
 * Narrows the variant, so the function that starts the async work can be read directly.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @returns Whether it is `Async`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Async, type AsyncContinuation, type Continuation, Deferred, type DeferredContinuation, isAsync, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const start: AsyncContinuation<number> = () => undefined;
 * const next: DeferredContinuation<number> = () => Ready(1);
 *
 * const held: Continuation<number> = Async(start);
 * const other: Continuation<number> = Deferred(next);
 *
 * assertEquals(isAsync(held), true);
 * assertEquals(isAsync(other), false);
 * ```
 */
export function isAsync<T>(
	self: Continuation<T>,
): self is Enum<Isolate<ContinuationVariants<T>, "Async">> & Continuation<T> {
	return isolate(self, "Async");
}

/**
 * Checks whether a continuation is `Async`, with the function that starts the async work satisfying a
 * predicate.
 *
 * On a continuation already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @param predicate Tests the function that starts the async work
 * @returns Whether it is `Async` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Async, type AsyncContinuation, type Continuation, isAsyncAnd } from "@sekhmet/effect/continuation/mini";
 *
 * const start: AsyncContinuation<number> = () => undefined;
 *
 * const held: Continuation<number> = Async(start);
 *
 * assertEquals(isAsyncAnd(held, (fn) => fn === start), true);
 * assertEquals(isAsyncAnd(held, () => false), false);
 * ```
 */
export function isAsyncAnd<T>(
	self: Enum<Isolate<ContinuationVariants<T>, "Async">> & Continuation<T>,
	predicate: (fn: AsyncContinuation<T>) => boolean,
): boolean;
/**
 * Checks whether a continuation is `Async`, with the function that starts the async work satisfying a
 * predicate, narrowing the variant when it is: the form for a continuation
 * not yet narrowed to `Async`.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @param predicate Tests the function that starts the async work
 * @returns Whether it is `Async` and the predicate holds
 */
export function isAsyncAnd<T>(
	self: Continuation<T>,
	predicate: (fn: AsyncContinuation<T>) => boolean,
): self is Enum<Isolate<ContinuationVariants<T>, "Async">> & Continuation<T>;
export function isAsyncAnd<T>(
	self: Continuation<T>,
	predicate: (fn: AsyncContinuation<T>) => boolean,
): boolean {
	return isolateAnd(self, "Async", predicate);
}

/**
 * Checks whether a continuation is `Deferred`: the computation needs one more step, which calling its function takes.
 *
 * Narrows the variant, so the function that takes the next step can be read directly.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @returns Whether it is `Deferred`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type Continuation, Deferred, type DeferredContinuation, isDeferred, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const next: DeferredContinuation<number> = () => Ready(1);
 * const value: number = 42;
 *
 * const held: Continuation<number> = Deferred(next);
 * const other: Continuation<number> = Ready(value);
 *
 * assertEquals(isDeferred(held), true);
 * assertEquals(isDeferred(other), false);
 * ```
 */
export function isDeferred<T>(
	self: Continuation<T>,
): self is Enum<Isolate<ContinuationVariants<T>, "Deferred">> &
	Continuation<T> {
	return isolate(self, "Deferred");
}

/**
 * Checks whether a continuation is `Deferred`, with the function that takes the next step satisfying a
 * predicate.
 *
 * On a continuation already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @param predicate Tests the function that takes the next step
 * @returns Whether it is `Deferred` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type Continuation, Deferred, type DeferredContinuation, isDeferredAnd, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const next: DeferredContinuation<number> = () => Ready(1);
 *
 * const held: Continuation<number> = Deferred(next);
 *
 * assertEquals(isDeferredAnd(held, (fn) => fn === next), true);
 * assertEquals(isDeferredAnd(held, () => false), false);
 * ```
 */
export function isDeferredAnd<T>(
	self: Enum<Isolate<ContinuationVariants<T>, "Deferred">> & Continuation<T>,
	predicate: (fn: DeferredContinuation<T>) => boolean,
): boolean;
/**
 * Checks whether a continuation is `Deferred`, with the function that takes the next step satisfying a
 * predicate, narrowing the variant when it is: the form for a continuation
 * not yet narrowed to `Deferred`.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @param predicate Tests the function that takes the next step
 * @returns Whether it is `Deferred` and the predicate holds
 */
export function isDeferredAnd<T>(
	self: Continuation<T>,
	predicate: (fn: DeferredContinuation<T>) => boolean,
): self is Enum<Isolate<ContinuationVariants<T>, "Deferred">> & Continuation<T>;
export function isDeferredAnd<T>(
	self: Continuation<T>,
	predicate: (fn: DeferredContinuation<T>) => boolean,
): boolean {
	return isolateAnd(self, "Deferred", predicate);
}

/**
 * Checks whether a continuation is `Chained`: the computation runs a first step, whose result a next step waits for.
 *
 * Narrows the variant, so the function that opens the steps can be read directly.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @returns Whether it is `Chained`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Chained, type Continuation, isChained, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const steps = { firstStep: () => Ready(Ok(1)), nextStep: () => Ready(2) };
 *
 * const held: Continuation<number> = Chained(steps);
 * const other: Continuation<number> = Ready(42);
 *
 * assertEquals(isChained(held), true);
 * assertEquals(isChained(other), false);
 * ```
 */
export function isChained<T>(
	self: Continuation<T>,
): self is Enum<Isolate<ContinuationVariants<T>, "Chained">> & Continuation<T> {
	return isolate(self, "Chained");
}

/**
 * Checks whether a continuation is `Chained`, with the function that opens the steps satisfying a
 * predicate.
 *
 * On a continuation already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @param predicate Tests the function that opens the steps
 * @returns Whether it is `Chained` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Chained, type Continuation, isChainedAnd, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const steps = { firstStep: () => Ready(Ok(1)), nextStep: () => Ready(2) };
 *
 * const held: Continuation<number> = Chained(steps);
 *
 * assertEquals(isChainedAnd(held, (fn) => fn((opened) => Object.is(opened, steps))), true);
 * assertEquals(isChainedAnd(held, () => false), false);
 * ```
 */
export function isChainedAnd<T>(
	self: Enum<Isolate<ContinuationVariants<T>, "Chained">> & Continuation<T>,
	predicate: (fn: ChainedContinuation<T>) => boolean,
): boolean;
/**
 * Checks whether a continuation is `Chained`, with the function that opens the steps satisfying a
 * predicate, narrowing the variant when it is: the form for a continuation
 * not yet narrowed to `Chained`.
 *
 * @template T The value the continuation eventually produces
 * @param self The continuation to check
 * @param predicate Tests the function that opens the steps
 * @returns Whether it is `Chained` and the predicate holds
 */
export function isChainedAnd<T>(
	self: Continuation<T>,
	predicate: (fn: ChainedContinuation<T>) => boolean,
): self is Enum<Isolate<ContinuationVariants<T>, "Chained">> & Continuation<T>;
export function isChainedAnd<T>(
	self: Continuation<T>,
	predicate: (fn: ChainedContinuation<T>) => boolean,
): boolean {
	return isolateAnd(self, "Chained", predicate);
}

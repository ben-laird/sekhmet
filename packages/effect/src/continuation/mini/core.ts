/**
 * The {@linkcode Continuation} class and its `Ready`, `Async`, `Deferred` and
 * `Bind` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { EffectResult } from "../../effect/mini/effect.ts";

/**
 * Function that handles asynchronous continuation resolution.
 * Receives a resolve callback to continue execution with a new continuation.
 * Optionally returns a cancellation function to clean up resources.
 *
 * @template T - The continuation value type
 */
export type AsyncContinuation<T> = (
	resolve: (continuation: Continuation<T>) => void,
) => Cancellation;

/**
 * Represents an optional cancellation callback.
 * When defined, this function is called to clean up resources when a fiber is cancelled.
 */
// biome-ignore lint/suspicious/noConfusingVoidType: necessary for types to work properly
export type Cancellation = void | CancellationFn;

/**
 * Function that performs cancellation cleanup.
 */
export type CancellationFn = () => void;

/**
 * Function that defers computation until explicitly evaluated.
 *
 * @template T - The continuation value type
 */
export type DeferredContinuation<T> = () => Continuation<T>;

/**
 * A source, and the handler waiting for its result.
 *
 * @template S - The source's success value type
 * @template F - The source's error type
 * @template T - The continuation value type
 */
export interface Binding<S, F, T> {
	/** Runs first. */
	readonly source: DeferredContinuation<EffectResult<S, F>>;
	/** Continues with the source's result, or with what the source threw. */
	readonly handler: (result: EffectResult<S, F>) => Continuation<T>;
}

/**
 * Function that opens a {@linkcode Binding} whose source types are hidden: the
 * caller passes a function that works for any of them.
 *
 * @template T - The continuation value type
 */
export type BindContinuation<T> = <R>(
	open: <S, F>(binding: Binding<S, F, T>) => R,
) => R;

/**
 * The variants of a {@linkcode Continuation}, for type-level work on them.
 *
 * @template T The value the continuation eventually produces
 */
type Variants<T> = Split<{
	/** The computation is done, with its value. */
	Ready: [value: T];
	/** The computation waits on async work, which resolves it with the next continuation. */
	Async: [fn: AsyncContinuation<T>];
	/** The computation needs one more step, which calling its function takes. */
	Deferred: [fn: DeferredContinuation<T>];
	/** The computation runs a source, whose result a handler continues with. */
	Bind: [fn: BindContinuation<T>];
}>;

export type { Variants as ContinuationVariants };

/**
 * One step of an effect's computation: `Ready(value)` when it is done,
 * `Async(fn)` when it waits on async work, `Deferred(fn)` when it needs one
 * more step, or `Bind(binding)` when a handler waits for a source's result. A
 * fiber steps through continuations until one is `Ready`.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { type Continuation, Deferred, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const step: Continuation<number> = Deferred(() => Ready(42));
 * const next = match(step)({
 * 	Ready: () => undefined,
 * 	Async: () => undefined,
 * 	Deferred: (fn) => fn(),
 * 	Bind: () => undefined,
 * });
 *
 * assertEquals(next, Ready(42));
 * ```
 *
 * @template T The value the continuation eventually produces
 */
export class Continuation<T> extends Enum<Variants<T>> {}

/**
 * The computation is done, with its value.
 *
 * @template T The value the continuation eventually produces
 * @param value The value
 * @returns The `Ready` continuation
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isReady, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const value: number = 42;
 *
 * assertEquals(isReady(Ready(value)), true);
 * ```
 */
export function Ready<T>(value: T): Continuation<T> {
	return new Continuation<T>("Ready", value);
}

/**
 * The computation waits on async work, which resolves it with the next continuation.
 *
 * @template T The value the continuation eventually produces
 * @param fn The function that starts the async work
 * @returns The `Async` continuation
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Async, type AsyncContinuation, isAsync } from "@sekhmet/effect/continuation/mini";
 *
 * const start: AsyncContinuation<number> = () => undefined;
 *
 * assertEquals(isAsync(Async(start)), true);
 * ```
 */
export function Async<T>(fn: AsyncContinuation<T>): Continuation<T> {
	return new Continuation<T>("Async", fn);
}

/**
 * The computation needs one more step, which calling its function takes.
 *
 * @template T The value the continuation eventually produces
 * @param fn The function that takes the next step
 * @returns The `Deferred` continuation
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Deferred, type DeferredContinuation, isDeferred, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const next: DeferredContinuation<number> = () => Ready(1);
 *
 * assertEquals(isDeferred(Deferred(next)), true);
 * ```
 */
export function Deferred<T>(fn: DeferredContinuation<T>): Continuation<T> {
	return new Continuation<T>("Deferred", fn);
}

/**
 * The computation runs a source, whose result a handler continues with.
 *
 * @template S The source's success value type
 * @template F The source's error type
 * @template T The value the continuation eventually produces
 * @param binding The source and its handler
 * @returns The `Bind` continuation
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Bind, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const bound = Bind({ source: () => Ready(Ok(42)), handler: Ready });
 *
 * assertEquals(unionKinds(bound), "Bind");
 * ```
 */
export function Bind<S, F, T>(binding: Binding<S, F, T>): Continuation<T> {
	const fn: BindContinuation<T> = (open) => open(binding);
	return new Continuation<T>("Bind", fn);
}

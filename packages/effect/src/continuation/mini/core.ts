/**
 * The {@linkcode Continuation} class and its `Ready`, `Async` and `Deferred`
 * constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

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
}>;

export type { Variants as ContinuationVariants };

/**
 * One step of an effect's computation: `Ready(value)` when it is done,
 * `Async(fn)` when it waits on async work, or `Deferred(fn)` when it needs
 * one more step. A fiber steps through continuations until one is `Ready`.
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

/**
 * Reading a continuation as an `Option`: `ready`, `async` and `deferred`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type {
	AsyncContinuation,
	Continuation,
	DeferredContinuation,
} from "./core.ts";

/**
 * The value, if it is `Ready`: `Some` of it for `Ready`, else `None`.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to read
 * @returns `Some(value)` for `Ready`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Async, type AsyncContinuation, type Continuation, Ready, ready } from "@sekhmet/effect/continuation/mini";
 *
 * const value: number = 42;
 * const start: AsyncContinuation<number> = () => undefined;
 *
 * const held: Continuation<number> = Ready(value);
 * const other: Continuation<number> = Async(start);
 *
 * assertEquals(unwrap(ready(held)), value);
 * assertEquals(isNone(ready(other)), true);
 * ```
 */
export function ready<T>(self: Continuation<T>): Option<T> {
	return match(self)({
		Ready: (value) => Some(value),
		Async: () => None<T>(),
		Deferred: () => None<T>(),
		Bind: () => None<T>(),
	});
}

/**
 * The function that starts the async work, if it is `Async`: `Some` of it for `Async`, else `None`.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to read
 * @returns `Some(fn)` for `Async`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Async, async, type AsyncContinuation, type Continuation, Deferred, type DeferredContinuation, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const start: AsyncContinuation<number> = () => undefined;
 * const next: DeferredContinuation<number> = () => Ready(1);
 *
 * const held: Continuation<number> = Async(start);
 * const other: Continuation<number> = Deferred(next);
 *
 * assertEquals(unwrap(async(held)), start);
 * assertEquals(isNone(async(other)), true);
 * ```
 */
export function async<T>(self: Continuation<T>): Option<AsyncContinuation<T>> {
	return match(self)({
		Ready: () => None<AsyncContinuation<T>>(),
		Async: (value) => Some(value),
		Deferred: () => None<AsyncContinuation<T>>(),
		Bind: () => None<AsyncContinuation<T>>(),
	});
}

/**
 * The function that takes the next step, if it is `Deferred`: `Some` of it for `Deferred`, else `None`.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to read
 * @returns `Some(fn)` for `Deferred`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { type Continuation, Deferred, deferred, type DeferredContinuation, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const next: DeferredContinuation<number> = () => Ready(1);
 * const value: number = 42;
 *
 * const held: Continuation<number> = Deferred(next);
 * const other: Continuation<number> = Ready(value);
 *
 * assertEquals(unwrap(deferred(held)), next);
 * assertEquals(isNone(deferred(other)), true);
 * ```
 */
export function deferred<T>(
	self: Continuation<T>,
): Option<DeferredContinuation<T>> {
	return match(self)({
		Ready: () => None<DeferredContinuation<T>>(),
		Async: () => None<DeferredContinuation<T>>(),
		Deferred: (value) => Some(value),
		Bind: () => None<DeferredContinuation<T>>(),
	});
}

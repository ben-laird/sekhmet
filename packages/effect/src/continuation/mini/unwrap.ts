/**
 * Getting a value out of a continuation: for `Ready`, `Async`, `Deferred` and
 * `Chained`, `expect…` and `unwrap…` return what it holds and panic otherwise,
 * and `unwrap…Or` and `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type {
	AsyncContinuation,
	ChainedContinuation,
	Continuation,
	DeferredContinuation,
} from "./core.ts";

/**
 * Returns the value of `Ready`, or panics with `message` otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Ready`
 * @returns The value
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Async, type AsyncContinuation, type Continuation, expectReady, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const value: number = 42;
 * const start: AsyncContinuation<number> = () => undefined;
 *
 * const held: Continuation<number> = Ready(value);
 * const other: Continuation<number> = Async(start);
 *
 * assertEquals(expectReady(held, "must be Ready"), value);
 * assertThrows(() => expectReady(other, "must be Ready"), Panic, "must be Ready");
 * ```
 */
export function expectReady<T>(self: Continuation<T>, message: string): T {
	assertIsolated(self, "Ready", message);

	return union(self);
}

/**
 * Returns the value of `Ready`, or panics otherwise. Prefer
 * {@linkcode expectReady}, whose message says why it should be `Ready`.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @returns The value
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with the message `Continuation unwrapReady failed!`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Async, type AsyncContinuation, type Continuation, Ready, unwrapReady } from "@sekhmet/effect/continuation/mini";
 *
 * const value: number = 42;
 * const start: AsyncContinuation<number> = () => undefined;
 *
 * const held: Continuation<number> = Ready(value);
 * const other: Continuation<number> = Async(start);
 *
 * assertEquals(unwrapReady(held), value);
 * assertThrows(() => unwrapReady(other), Panic, "Continuation unwrapReady failed!");
 * ```
 */
export function unwrapReady<T>(self: Continuation<T>): T {
	return expectReady(self, "Continuation unwrapReady failed!");
}

/**
 * Returns the value of `Ready`, or `fallback` otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param fallback What to return if it is not `Ready`
 * @returns The value, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Async, type AsyncContinuation, type Continuation, Ready, unwrapReadyOr } from "@sekhmet/effect/continuation/mini";
 *
 * const value: number = 42;
 * const start: AsyncContinuation<number> = () => undefined;
 *
 * const held: Continuation<number> = Ready(value);
 * const other: Continuation<number> = Async(start);
 *
 * assertEquals(unwrapReadyOr(held, 0), value);
 * assertEquals(unwrapReadyOr(other, value), value);
 * ```
 */
export function unwrapReadyOr<T>(self: Continuation<T>, fallback: T): T {
	return match(self)({
		Ready: (value) => value,
		Async: () => fallback,
		Deferred: () => fallback,
		Chained: () => fallback,
	});
}

/**
 * Returns the value of `Ready`, or computes one from the value otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param fallback Computes the result from the value, if it is not `Ready`
 * @returns The value, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Async, type AsyncContinuation, type Continuation, Ready, unwrapReadyOrElse } from "@sekhmet/effect/continuation/mini";
 *
 * const value: number = 42;
 * const start: AsyncContinuation<number> = () => undefined;
 *
 * const held: Continuation<number> = Ready(value);
 * const other: Continuation<number> = Async(start);
 *
 * assertEquals(unwrapReadyOrElse(held, () => (0)), value);
 * assertEquals(unwrapReadyOrElse(other, () => value), value);
 * ```
 */
export function unwrapReadyOrElse<T>(
	self: Continuation<T>,
	fallback: (other: Continuation<T>) => T,
): T {
	return match(self)({
		Ready: (value) => value,
		Async: () => fallback(self),
		Deferred: () => fallback(self),
		Chained: () => fallback(self),
	});
}

/**
 * Returns the function that starts the async work of `Async`, or panics with `message` otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Async`
 * @returns The function that starts the async work
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Async, type AsyncContinuation, type Continuation, Deferred, type DeferredContinuation, expectAsync, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const start: AsyncContinuation<number> = () => undefined;
 * const next: DeferredContinuation<number> = () => Ready(1);
 *
 * const held: Continuation<number> = Async(start);
 * const other: Continuation<number> = Deferred(next);
 *
 * assertEquals(expectAsync(held, "must be Async"), start);
 * assertThrows(() => expectAsync(other, "must be Async"), Panic, "must be Async");
 * ```
 */
export function expectAsync<T>(
	self: Continuation<T>,
	message: string,
): AsyncContinuation<T> {
	assertIsolated(self, "Async", message);

	return union(self);
}

/**
 * Returns the function that starts the async work of `Async`, or panics otherwise. Prefer
 * {@linkcode expectAsync}, whose message says why it should be `Async`.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @returns The function that starts the async work
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with the message `Continuation unwrapAsync failed!`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Async, type AsyncContinuation, type Continuation, Deferred, type DeferredContinuation, Ready, unwrapAsync } from "@sekhmet/effect/continuation/mini";
 *
 * const start: AsyncContinuation<number> = () => undefined;
 * const next: DeferredContinuation<number> = () => Ready(1);
 *
 * const held: Continuation<number> = Async(start);
 * const other: Continuation<number> = Deferred(next);
 *
 * assertEquals(unwrapAsync(held), start);
 * assertThrows(() => unwrapAsync(other), Panic, "Continuation unwrapAsync failed!");
 * ```
 */
export function unwrapAsync<T>(self: Continuation<T>): AsyncContinuation<T> {
	return expectAsync(self, "Continuation unwrapAsync failed!");
}

/**
 * Returns the function that starts the async work of `Async`, or `fallback` otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param fallback What to return if it is not `Async`
 * @returns The function that starts the async work, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Async, type AsyncContinuation, type Continuation, Deferred, type DeferredContinuation, Ready, unwrapAsyncOr } from "@sekhmet/effect/continuation/mini";
 *
 * const start: AsyncContinuation<number> = () => undefined;
 * const next: DeferredContinuation<number> = () => Ready(1);
 *
 * const held: Continuation<number> = Async(start);
 * const other: Continuation<number> = Deferred(next);
 *
 * assertEquals(unwrapAsyncOr(held, () => undefined), start);
 * assertEquals(unwrapAsyncOr(other, start), start);
 * ```
 */
export function unwrapAsyncOr<T>(
	self: Continuation<T>,
	fallback: AsyncContinuation<T>,
): AsyncContinuation<T> {
	return match(self)({
		Ready: () => fallback,
		Async: (value) => value,
		Deferred: () => fallback,
		Chained: () => fallback,
	});
}

/**
 * Returns the function that starts the async work of `Async`, or computes one from the value otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param fallback Computes the result from the value, if it is not `Async`
 * @returns The function that starts the async work, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Async, type AsyncContinuation, type Continuation, Deferred, type DeferredContinuation, Ready, unwrapAsyncOrElse } from "@sekhmet/effect/continuation/mini";
 *
 * const start: AsyncContinuation<number> = () => undefined;
 * const next: DeferredContinuation<number> = () => Ready(1);
 *
 * const held: Continuation<number> = Async(start);
 * const other: Continuation<number> = Deferred(next);
 *
 * assertEquals(unwrapAsyncOrElse(held, () => (() => undefined)), start);
 * assertEquals(unwrapAsyncOrElse(other, () => start), start);
 * ```
 */
export function unwrapAsyncOrElse<T>(
	self: Continuation<T>,
	fallback: (other: Continuation<T>) => AsyncContinuation<T>,
): AsyncContinuation<T> {
	return match(self)({
		Ready: () => fallback(self),
		Async: (value) => value,
		Deferred: () => fallback(self),
		Chained: () => fallback(self),
	});
}

/**
 * Returns the function that takes the next step of `Deferred`, or panics with `message` otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Deferred`
 * @returns The function that takes the next step
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { type Continuation, Deferred, type DeferredContinuation, expectDeferred, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const next: DeferredContinuation<number> = () => Ready(1);
 * const value: number = 42;
 *
 * const held: Continuation<number> = Deferred(next);
 * const other: Continuation<number> = Ready(value);
 *
 * assertEquals(expectDeferred(held, "must be Deferred"), next);
 * assertThrows(() => expectDeferred(other, "must be Deferred"), Panic, "must be Deferred");
 * ```
 */
export function expectDeferred<T>(
	self: Continuation<T>,
	message: string,
): DeferredContinuation<T> {
	assertIsolated(self, "Deferred", message);

	return union(self);
}

/**
 * Returns the function that takes the next step of `Deferred`, or panics otherwise. Prefer
 * {@linkcode expectDeferred}, whose message says why it should be `Deferred`.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @returns The function that takes the next step
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with the message `Continuation unwrapDeferred failed!`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { type Continuation, Deferred, type DeferredContinuation, Ready, unwrapDeferred } from "@sekhmet/effect/continuation/mini";
 *
 * const next: DeferredContinuation<number> = () => Ready(1);
 * const value: number = 42;
 *
 * const held: Continuation<number> = Deferred(next);
 * const other: Continuation<number> = Ready(value);
 *
 * assertEquals(unwrapDeferred(held), next);
 * assertThrows(() => unwrapDeferred(other), Panic, "Continuation unwrapDeferred failed!");
 * ```
 */
export function unwrapDeferred<T>(
	self: Continuation<T>,
): DeferredContinuation<T> {
	return expectDeferred(self, "Continuation unwrapDeferred failed!");
}

/**
 * Returns the function that takes the next step of `Deferred`, or `fallback` otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param fallback What to return if it is not `Deferred`
 * @returns The function that takes the next step, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type Continuation, Deferred, type DeferredContinuation, Ready, unwrapDeferredOr } from "@sekhmet/effect/continuation/mini";
 *
 * const next: DeferredContinuation<number> = () => Ready(1);
 * const value: number = 42;
 *
 * const held: Continuation<number> = Deferred(next);
 * const other: Continuation<number> = Ready(value);
 *
 * assertEquals(unwrapDeferredOr(held, () => Ready(0)), next);
 * assertEquals(unwrapDeferredOr(other, next), next);
 * ```
 */
export function unwrapDeferredOr<T>(
	self: Continuation<T>,
	fallback: DeferredContinuation<T>,
): DeferredContinuation<T> {
	return match(self)({
		Ready: () => fallback,
		Async: () => fallback,
		Deferred: (value) => value,
		Chained: () => fallback,
	});
}

/**
 * Returns the function that takes the next step of `Deferred`, or computes one from the value otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param fallback Computes the result from the value, if it is not `Deferred`
 * @returns The function that takes the next step, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type Continuation, Deferred, type DeferredContinuation, Ready, unwrapDeferredOrElse } from "@sekhmet/effect/continuation/mini";
 *
 * const next: DeferredContinuation<number> = () => Ready(1);
 * const value: number = 42;
 *
 * const held: Continuation<number> = Deferred(next);
 * const other: Continuation<number> = Ready(value);
 *
 * assertEquals(unwrapDeferredOrElse(held, () => (() => Ready(0))), next);
 * assertEquals(unwrapDeferredOrElse(other, () => next), next);
 * ```
 */
export function unwrapDeferredOrElse<T>(
	self: Continuation<T>,
	fallback: (other: Continuation<T>) => DeferredContinuation<T>,
): DeferredContinuation<T> {
	return match(self)({
		Ready: () => fallback(self),
		Async: () => fallback(self),
		Deferred: (value) => value,
		Chained: () => fallback(self),
	});
}

/**
 * Returns the function that opens the steps of `Chained`, or panics with `message` otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Chained`
 * @returns The function that opens the steps
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Chained, type Continuation, expectChained, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const steps = { firstStep: () => Ready(Ok(1)), nextStep: () => Ready(2) };
 *
 * const held: Continuation<number> = Chained(steps);
 * const other: Continuation<number> = Ready(42);
 *
 * const open = expectChained(held, "must be Chained");
 *
 * assertEquals(open((opened) => Object.is(opened, steps)), true);
 * assertThrows(() => expectChained(other, "must be Chained"), Panic, "must be Chained");
 * ```
 */
export function expectChained<T>(
	self: Continuation<T>,
	message: string,
): ChainedContinuation<T> {
	assertIsolated(self, "Chained", message);

	return union(self);
}

/**
 * Returns the function that opens the steps of `Chained`, or panics otherwise. Prefer
 * {@linkcode expectChained}, whose message says why it should be `Chained`.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @returns The function that opens the steps
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with the message `Continuation unwrapChained failed!`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Chained, type Continuation, Ready, unwrapChained } from "@sekhmet/effect/continuation/mini";
 *
 * const steps = { firstStep: () => Ready(Ok(1)), nextStep: () => Ready(2) };
 *
 * const held: Continuation<number> = Chained(steps);
 * const other: Continuation<number> = Ready(42);
 *
 * const open = unwrapChained(held);
 *
 * assertEquals(open((opened) => Object.is(opened, steps)), true);
 * assertThrows(() => unwrapChained(other), Panic, "Continuation unwrapChained failed!");
 * ```
 */
export function unwrapChained<T>(
	self: Continuation<T>,
): ChainedContinuation<T> {
	return expectChained(self, "Continuation unwrapChained failed!");
}

/**
 * Returns the function that opens the steps of `Chained`, or `fallback` otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param fallback What to return if it is not `Chained`
 * @returns The function that opens the steps, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Chained, type Continuation, Ready, unwrapChained, unwrapChainedOr } from "@sekhmet/effect/continuation/mini";
 *
 * const steps = { firstStep: () => Ready(Ok(1)), nextStep: () => Ready(2) };
 *
 * const held: Continuation<number> = Chained(steps);
 * const other: Continuation<number> = Ready(42);
 *
 * const open = unwrapChained(held);
 *
 * assertEquals(unwrapChainedOr(held, unwrapChained(Chained(steps))), open);
 * assertEquals(unwrapChainedOr(other, open), open);
 * ```
 */
export function unwrapChainedOr<T>(
	self: Continuation<T>,
	fallback: ChainedContinuation<T>,
): ChainedContinuation<T> {
	return match(self)({
		Ready: () => fallback,
		Async: () => fallback,
		Deferred: () => fallback,
		Chained: (value) => value,
	});
}

/**
 * Returns the function that opens the steps of `Chained`, or computes one from the value otherwise.
 *
 * @template T The value the continuation eventually produces
 * @param self The value to unwrap
 * @param fallback Computes the result from the value, if it is not `Chained`
 * @returns The function that opens the steps, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Chained, type Continuation, Ready, unwrapChained, unwrapChainedOrElse } from "@sekhmet/effect/continuation/mini";
 *
 * const steps = { firstStep: () => Ready(Ok(1)), nextStep: () => Ready(2) };
 *
 * const held: Continuation<number> = Chained(steps);
 * const other: Continuation<number> = Ready(42);
 *
 * const open = unwrapChained(held);
 *
 * assertEquals(unwrapChainedOrElse(held, () => unwrapChained(Chained(steps))), open);
 * assertEquals(unwrapChainedOrElse(other, () => open), open);
 * ```
 */
export function unwrapChainedOrElse<T>(
	self: Continuation<T>,
	fallback: (other: Continuation<T>) => ChainedContinuation<T>,
): ChainedContinuation<T> {
	return match(self)({
		Ready: () => fallback(self),
		Async: () => fallback(self),
		Deferred: () => fallback(self),
		Chained: (value) => value,
	});
}

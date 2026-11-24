/**
 * Testing a signal: `isNext`, `isDone`, `isFailed`, `isClosed` and
 * `isTerminal`, with an `…And` form for each variant that holds something.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Closing, Signal, SignalVariants, Terminal } from "./core.ts";

/**
 * Checks whether the signal carries a value.
 *
 * Narrows the variant, so its value can be read directly.
 *
 * @template T The type of the values
 * @param self The signal to check
 * @returns Whether it is `Next`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done, isNext, Next } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(isNext(Next(1)), true);
 * assertEquals(isNext(Done()), false);
 * ```
 */
export function isNext<T>(
	self: Signal<T>,
): self is Enum<Isolate<SignalVariants<T>, "Next">> & Signal<T> {
	return isolate(self, "Next");
}

/**
 * Checks whether the signal carries a value that satisfies a predicate.
 *
 * Narrows the variant, and the type a type-guard predicate guards.
 *
 * @template T The type of the values
 * @template U The type the predicate guards
 * @param self The signal to check
 * @param predicate Tests the value
 * @returns Whether it is `Next` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done, isNextAnd, Next } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(isNextAnd(Next(4), (n) => n % 2 === 0), true);
 * assertEquals(isNextAnd(Next(3), (n) => n % 2 === 0), false);
 * assertEquals(isNextAnd(Done(), () => true), false);
 * ```
 */
export function isNextAnd<T, U extends T>(
	self: Signal<T>,
	predicate: ((value: T) => value is U) | ((value: T) => boolean),
): self is Enum<Isolate<SignalVariants<U>, "Next">> & Signal<U> {
	return isolateAnd(self, "Next", predicate);
}

/**
 * Checks whether the producer finished.
 *
 * @template T The type of the values
 * @param self The signal to check
 * @returns Whether it is `Done`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done, isDone, Next } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(isDone(Done()), true);
 * assertEquals(isDone(Next(1)), false);
 * ```
 */
export function isDone<T>(
	self: Signal<T>,
): self is Enum<Isolate<SignalVariants<T>, "Done">> & Signal<never> {
	return isolate(self, "Done");
}

/**
 * Checks whether the producer failed.
 *
 * Narrows the variant, so its error can be read directly.
 *
 * @template T The type of the values
 * @param self The signal to check
 * @returns Whether it is `Failed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, isFailed, Next } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(isFailed(Failed("offline")), true);
 * assertEquals(isFailed(Next(1)), false);
 * ```
 */
export function isFailed<T>(
	self: Signal<T>,
): self is Enum<Isolate<SignalVariants<T>, "Failed">> & Signal<never> {
	return isolate(self, "Failed");
}

/**
 * Checks whether the producer failed with an error that satisfies a
 * predicate.
 *
 * @template T The type of the values
 * @param self The signal to check
 * @param predicate Tests the error
 * @returns Whether it is `Failed` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, isFailedAnd } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(isFailedAnd(Failed("offline"), (e) => e === "offline"), true);
 * assertEquals(isFailedAnd(Failed("offline"), (e) => e === "timeout"), false);
 * ```
 */
export function isFailedAnd<T>(
	self: Signal<T>,
	predicate: (error: unknown) => boolean,
): self is Enum<Isolate<SignalVariants<T>, "Failed">> & Signal<never> {
	return isolateAnd(self, "Failed", predicate);
}

/**
 * Checks whether the connection was severed.
 *
 * Narrows the variant, so who closed it can be read directly.
 *
 * @template T The type of the values
 * @param self The signal to check
 * @returns Whether it is `Closed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, Done, isClosed } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(isClosed(Closed({ by: "sender" })), true);
 * assertEquals(isClosed(Done()), false);
 * ```
 */
export function isClosed<T>(
	self: Signal<T>,
): self is Enum<Isolate<SignalVariants<T>, "Closed">> & Signal<never> {
	return isolate(self, "Closed");
}

/**
 * Checks whether the connection was severed, and who severed it satisfies
 * a predicate.
 *
 * @template T The type of the values
 * @param self The signal to check
 * @param predicate Tests who closed it
 * @returns Whether it is `Closed` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, isClosedAnd } from "@sekhmet/nun/signal/mini";
 *
 * const signal = Closed({ by: "receiver" });
 * assertEquals(isClosedAnd(signal, ({ by }) => by === "receiver"), true);
 * assertEquals(isClosedAnd(signal, ({ by }) => by === "sender"), false);
 * ```
 */
export function isClosedAnd<T>(
	self: Signal<T>,
	predicate: (closing: Closing) => boolean,
): self is Enum<Isolate<SignalVariants<T>, "Closed">> & Signal<never> {
	return isolateAnd(self, "Closed", predicate);
}

/**
 * Checks whether the signal ends the stream: `Done`, `Failed` or `Closed`.
 * Nothing is delivered after one.
 *
 * @template T The type of the values
 * @param self The signal to check
 * @returns Whether it is a {@linkcode Terminal}
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, Done, Failed, isTerminal, Next } from "@sekhmet/nun/signal/mini";
 *
 * const terminals = [Done(), Failed("x"), Closed({ by: "sender" })];
 * assertEquals(terminals.map((signal) => isTerminal(signal)), [true, true, true]);
 * assertEquals(isTerminal(Next(1)), false);
 * ```
 */
export function isTerminal<T>(self: Signal<T>): self is Terminal & Signal<T> {
	return !isolate(self, "Next");
}

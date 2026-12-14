/**
 * Testing a signal: `isNext`, `isNextAnd`, `isEnded` and `isEndedAnd`.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import type { Signal, SignalEnd, SignalValue, SignalVariants } from "./core.ts";

/**
 * Checks whether the signal carries a value.
 *
 * Narrows the variant, so its value can be read directly.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal to check
 * @returns Whether it is `Next`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, isNext, Next } from "@sekhmet/nun/signal/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(isNext(Next(1)), true);
 * assertEquals(isNext(Ended(Ok(Done()))), false);
 * ```
 */
export function isNext<T, R>(
	self: Signal<T, R>,
): self is Enum<Isolate<SignalVariants<T, R>, "Next">> & Signal<T, R>;
/**
 * `isNext` on a signal read as a whole, main or mini: its value and end
 * types come from `S` ({@linkcode SignalValue}, {@linkcode SignalEnd}), so a
 * main `Signal` with an object payload infers them. The first overload,
 * generic in `T` and `R`, takes explicit type arguments and generic signals.
 *
 * @template S The signal type
 * @param self The signal to check
 * @returns Whether it is `Next`
 */
export function isNext<S extends Signal<unknown, unknown>>(
	self: S,
): self is S &
	Enum<Isolate<SignalVariants<SignalValue<S>, SignalEnd<S>>, "Next">>;
export function isNext<T, R>(
	self: Signal<T, R>,
): self is Enum<Isolate<SignalVariants<T, R>, "Next">> & Signal<T, R> {
	return isolate(self, "Next");
}

/**
 * Checks whether the signal carries a value that satisfies a predicate.
 *
 * Narrows the variant, and the type a type-guard predicate guards.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @template U The type the predicate guards
 * @param self The signal to check
 * @param predicate Tests the value
 * @returns Whether it is `Next` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNextAnd, Next } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(isNextAnd(Next(4), (n) => n % 2 === 0), true);
 * assertEquals(isNextAnd(Next(3), (n) => n % 2 === 0), false);
 * ```
 */
export function isNextAnd<T, R, U extends T>(
	self: Signal<T, R>,
	predicate: ((value: T) => value is U) | ((value: T) => boolean),
): self is Enum<Isolate<SignalVariants<U, R>, "Next">> & Signal<U, R>;
/**
 * `isNextAnd` on a signal read as a whole, main or mini: its value and end
 * types come from `S` ({@linkcode SignalValue}, {@linkcode SignalEnd}), so a
 * main `Signal` with an object payload infers them. The first overload,
 * generic in `T` and `R`, takes explicit type arguments and generic signals.
 *
 * @template S The signal type
 * @param self The signal to check
 * @param predicate Tests the value
 * @returns Whether it is `Next` and the predicate holds
 */
export function isNextAnd<S extends Signal<unknown, unknown>>(
	self: S,
	predicate: (value: SignalValue<S>) => boolean,
): self is S &
	Enum<Isolate<SignalVariants<SignalValue<S>, SignalEnd<S>>, "Next">>;
export function isNextAnd<T, R, U extends T>(
	self: Signal<T, R>,
	predicate: ((value: T) => value is U) | ((value: T) => boolean),
): self is Enum<Isolate<SignalVariants<U, R>, "Next">> & Signal<U, R> {
	return isolateAnd(self, "Next", predicate);
}

/**
 * Checks whether the signal ends the stream. Nothing is delivered after
 * one.
 *
 * Narrows the variant, so its outcome can be read directly.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal to check
 * @returns Whether it is `Ended`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, isEnded, Next } from "@sekhmet/nun/signal/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(isEnded(Ended(Ok(Done()))), true);
 * assertEquals(isEnded(Next(1)), false);
 * ```
 */
export function isEnded<T, R>(
	self: Signal<T, R>,
): self is Enum<Isolate<SignalVariants<T, R>, "Ended">> & Signal<never, R>;
/**
 * `isEnded` on a signal read as a whole, main or mini: its value and end
 * types come from `S` ({@linkcode SignalValue}, {@linkcode SignalEnd}), so a
 * main `Signal` with an object payload infers them. The first overload,
 * generic in `T` and `R`, takes explicit type arguments and generic signals.
 *
 * @template S The signal type
 * @param self The signal to check
 * @returns Whether it is `Ended`
 */
export function isEnded<S extends Signal<unknown, unknown>>(
	self: S,
): self is S &
	Enum<Isolate<SignalVariants<SignalValue<S>, SignalEnd<S>>, "Ended">>;
export function isEnded<T, R>(
	self: Signal<T, R>,
): self is Enum<Isolate<SignalVariants<T, R>, "Ended">> & Signal<never, R> {
	return isolate(self, "Ended");
}

/**
 * Checks whether the signal ends the stream with an outcome that
 * satisfies a predicate.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal to check
 * @param predicate Tests the outcome
 * @returns Whether it is `Ended` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, isEndedAnd } from "@sekhmet/nun/signal/mini";
 * import { isPanicked, Ok, Panicked } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(isEndedAnd(Ended(Panicked("bug")), isPanicked), true);
 * assertEquals(isEndedAnd(Ended(Ok(Done())), isPanicked), false);
 * ```
 */
export function isEndedAnd<T, R>(
	self: Signal<T, R>,
	predicate: (outcome: Outcome<R>) => boolean,
): self is Enum<Isolate<SignalVariants<T, R>, "Ended">> & Signal<never, R>;
/**
 * `isEndedAnd` on a signal read as a whole, main or mini: its value and end
 * types come from `S` ({@linkcode SignalValue}, {@linkcode SignalEnd}), so a
 * main `Signal` with an object payload infers them. The first overload,
 * generic in `T` and `R`, takes explicit type arguments and generic signals.
 *
 * @template S The signal type
 * @param self The signal to check
 * @param predicate Tests the outcome
 * @returns Whether it is `Ended` and the predicate holds
 */
export function isEndedAnd<S extends Signal<unknown, unknown>>(
	self: S,
	predicate: (outcome: Outcome<SignalEnd<S>>) => boolean,
): self is S &
	Enum<Isolate<SignalVariants<SignalValue<S>, SignalEnd<S>>, "Ended">>;
export function isEndedAnd<T, R>(
	self: Signal<T, R>,
	predicate: (outcome: Outcome<R>) => boolean,
): self is Enum<Isolate<SignalVariants<T, R>, "Ended">> & Signal<never, R> {
	return isolateAnd(self, "Ended", predicate);
}

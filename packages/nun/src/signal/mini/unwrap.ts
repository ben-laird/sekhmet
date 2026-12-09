/**
 * Taking what a signal holds, or panicking: `expect`, `unwrap`,
 * `unwrapOr` and `unwrapOrElse` take a value; `expectEnded` and
 * `unwrapEnded` take the end's outcome.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import type { Signal, SignalEnd, SignalValue } from "./core.ts";

/**
 * Takes the signal's value, or panics with `message`.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal
 * @param message The panic's message when it is not `Next`
 * @returns The value
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Ended`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expect, Next } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(expect(Next(1), "a value"), 1);
 * ```
 */
export function expect<T, R>(self: Signal<T, R>, message: string): T;
/**
 * `expect` on a signal read as a whole, main or mini: its value and end
 * types come from `S` ({@linkcode SignalValue}, {@linkcode SignalEnd}), so a
 * main `Signal` with an object payload infers them. The first overload,
 * generic in `T` and `R`, takes explicit type arguments and generic signals.
 *
 * @template S The signal type
 * @param self The signal
 * @param message The panic's message when it is not `Next`
 * @returns The value
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Ended`
 */
export function expect<S extends Signal<unknown, unknown>>(
	self: S,
	message: string,
): SignalValue<S>;
export function expect<T, R>(self: Signal<T, R>, message: string): T {
	assertIsolated(self, "Next", message);

	return union(self);
}

/**
 * Takes the signal's value, or panics.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal
 * @returns The value
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Ended`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Next, unwrap } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(unwrap(Next(1)), 1);
 * ```
 */
export function unwrap<T, R>(self: Signal<T, R>): T;
/**
 * `unwrap` on a signal read as a whole, main or mini: its value and end
 * types come from `S` ({@linkcode SignalValue}, {@linkcode SignalEnd}), so a
 * main `Signal` with an object payload infers them. The first overload,
 * generic in `T` and `R`, takes explicit type arguments and generic signals.
 *
 * @template S The signal type
 * @param self The signal
 * @returns The value
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Ended`
 */
export function unwrap<S extends Signal<unknown, unknown>>(
	self: S,
): SignalValue<S>;
export function unwrap<T, R>(self: Signal<T, R>): T {
	return expect(self, "Signal unwrap failed!");
}

/**
 * Takes the signal's value, or `fallback` for an end.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal
 * @param fallback What an end gives
 * @returns The value, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, Next, unwrapOr } from "@sekhmet/nun/signal/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(unwrapOr(Next(1), 0), 1);
 * assertEquals(unwrapOr(Ended<number>(Ok(Done())), 0), 0);
 * ```
 */
export function unwrapOr<T, R>(self: Signal<T, R>, fallback: T): T;
/**
 * `unwrapOr` on a signal read as a whole, main or mini: its value and end
 * types come from `S` ({@linkcode SignalValue}, {@linkcode SignalEnd}), so a
 * main `Signal` with an object payload infers them. The first overload,
 * generic in `T` and `R`, takes explicit type arguments and generic signals.
 *
 * @template S The signal type
 * @param self The signal
 * @param fallback What an end gives
 * @returns The value, or `fallback`
 */
export function unwrapOr<S extends Signal<unknown, unknown>>(
	self: S,
	fallback: SignalValue<S>,
): SignalValue<S>;
export function unwrapOr<T, R>(self: Signal<T, R>, fallback: T): T {
	return match(self)({
		Next: (value) => value,
		Ended: () => fallback,
	});
}

/**
 * Takes the signal's value, or computes one from the end's outcome.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal
 * @param fallback Computes what an end gives, from its outcome
 * @returns The value, or what `fallback` computed
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ended, Next, unwrapOrElse } from "@sekhmet/nun/signal/mini";
 * import { Panicked } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(unwrapOrElse(Next(1), () => 0), 1);
 * assertEquals(unwrapOrElse(Ended<number>(Panicked("bug")), () => 0), 0);
 * ```
 */
export function unwrapOrElse<T, R>(
	self: Signal<T, R>,
	fallback: (outcome: Outcome<R>) => T,
): T;
/**
 * `unwrapOrElse` on a signal read as a whole, main or mini: its value and end
 * types come from `S` ({@linkcode SignalValue}, {@linkcode SignalEnd}), so a
 * main `Signal` with an object payload infers them. The first overload,
 * generic in `T` and `R`, takes explicit type arguments and generic signals.
 *
 * @template S The signal type
 * @param self The signal
 * @param fallback Computes what an end gives, from its outcome
 * @returns The value, or what `fallback` computed
 */
export function unwrapOrElse<S extends Signal<unknown, unknown>>(
	self: S,
	fallback: (outcome: Outcome<SignalEnd<S>>) => SignalValue<S>,
): SignalValue<S>;
export function unwrapOrElse<T, R>(
	self: Signal<T, R>,
	fallback: (outcome: Outcome<R>) => T,
): T {
	return match(self)({
		Next: (value) => value,
		Ended: (outcome) => fallback(outcome),
	});
}

/**
 * Takes the end's outcome, or panics with `message`.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal
 * @param message The panic's message when it is not `Ended`
 * @returns The outcome
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Next`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, expectEnded } from "@sekhmet/nun/signal/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(expectEnded(Ended(Ok(Done())), "an end"), Ok(Done()));
 * ```
 */
export function expectEnded<T, R>(
	self: Signal<T, R>,
	message: string,
): Outcome<R>;
/**
 * `expectEnded` on a signal read as a whole, main or mini: its value and end
 * types come from `S` ({@linkcode SignalValue}, {@linkcode SignalEnd}), so a
 * main `Signal` with an object payload infers them. The first overload,
 * generic in `T` and `R`, takes explicit type arguments and generic signals.
 *
 * @template S The signal type
 * @param self The signal
 * @param message The panic's message when it is not `Ended`
 * @returns The outcome
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Next`
 */
export function expectEnded<S extends Signal<unknown, unknown>>(
	self: S,
	message: string,
): Outcome<SignalEnd<S>>;
export function expectEnded<T, R>(
	self: Signal<T, R>,
	message: string,
): Outcome<R> {
	assertIsolated(self, "Ended", message);

	return union(self);
}

/**
 * Takes the end's outcome, or panics.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal
 * @returns The outcome
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Next`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ended, unwrapEnded } from "@sekhmet/nun/signal/mini";
 * import { Panicked } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(unwrapEnded(Ended(Panicked("bug"))), Panicked("bug"));
 * ```
 */
export function unwrapEnded<T, R>(self: Signal<T, R>): Outcome<R>;
/**
 * `unwrapEnded` on a signal read as a whole, main or mini: its value and end
 * types come from `S` ({@linkcode SignalValue}, {@linkcode SignalEnd}), so a
 * main `Signal` with an object payload infers them. The first overload,
 * generic in `T` and `R`, takes explicit type arguments and generic signals.
 *
 * @template S The signal type
 * @param self The signal
 * @returns The outcome
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Next`
 */
export function unwrapEnded<S extends Signal<unknown, unknown>>(
	self: S,
): Outcome<SignalEnd<S>>;
export function unwrapEnded<T, R>(self: Signal<T, R>): Outcome<R> {
	return expectEnded(self, "Signal unwrapEnded failed!");
}

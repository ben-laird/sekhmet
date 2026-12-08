/**
 * Transforming a signal: `map` and `inspect` act on a value, `mapEnded`
 * and `inspectEnded` on the end.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import { Ended, Next, type Signal } from "./core.ts";

/**
 * Maps a `Next` signal's value, and passes an end through unchanged.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @template U The type of the mapped values
 * @param self The signal
 * @param mapping Maps the value
 * @returns `Next(mapping(value))`, or the same end
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, map, Next } from "@sekhmet/nun/signal/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(map(Next(21), (n) => n * 2), Next(42));
 * assertEquals(map(Ended(Ok(Done())), (n: number) => n * 2), Ended(Ok(Done())));
 * ```
 */
export function map<T, R, U>(
	self: Signal<T, R>,
	mapping: (value: T) => U,
): Signal<U, R> {
	return match(self)({
		Next: (value) => Next<U, R>(mapping(value)),
		Ended: (outcome) => Ended<U, R>(outcome),
	});
}

/**
 * Maps an `Ended` signal's outcome, and passes a value through unchanged.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @template S The type of the mapped end
 * @param self The signal
 * @param mapping Maps the outcome
 * @returns `Ended(mapping(outcome))`, or the same value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, mapEnded, Next } from "@sekhmet/nun/signal/mini";
 * import { map, Ok } from "@sekhmet/panic/outcome/mini";
 *
 * const counted = mapEnded(Ended(Ok(Done())), (outcome) => map(outcome, () => 3));
 * assertEquals(counted, Ended(Ok(3)));
 * assertEquals(mapEnded(Next(1), (outcome) => outcome), Next(1));
 * ```
 */
export function mapEnded<T, R, S>(
	self: Signal<T, R>,
	mapping: (outcome: Outcome<R>) => Outcome<S>,
): Signal<T, S> {
	return match(self)({
		Next: (value) => Next<T, S>(value),
		Ended: (outcome) => Ended<T, S>(mapping(outcome)),
	});
}

/**
 * Calls `f` with a `Next` signal's value, and returns the signal.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal
 * @param f Sees the value
 * @returns The same signal
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { inspect, Next } from "@sekhmet/nun/signal/mini";
 *
 * const seen: number[] = [];
 * inspect(Next(1), (value) => void seen.push(value));
 * assertEquals(seen, [1]);
 * ```
 */
export function inspect<T, R>(
	self: Signal<T, R>,
	f: (value: T) => void,
): Signal<T, R> {
	match(self)({
		Next: (value) => f(value),
		Ended: () => undefined,
	});
	return self;
}

/**
 * Calls `f` with an `Ended` signal's outcome, and returns the signal.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal
 * @param f Sees the outcome
 * @returns The same signal
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, inspectEnded, Next } from "@sekhmet/nun/signal/mini";
 * import { isOk, Ok } from "@sekhmet/panic/outcome/mini";
 *
 * const seen: boolean[] = [];
 * inspectEnded(Next(1), (outcome) => void seen.push(isOk(outcome)));
 * inspectEnded(Ended(Ok(Done())), (outcome) => void seen.push(isOk(outcome)));
 * assertEquals(seen, [true]);
 * ```
 */
export function inspectEnded<T, R>(
	self: Signal<T, R>,
	f: (outcome: Outcome<R>) => void,
): Signal<T, R> {
	match(self)({
		Next: () => undefined,
		Ended: (outcome) => f(outcome),
	});
	return self;
}

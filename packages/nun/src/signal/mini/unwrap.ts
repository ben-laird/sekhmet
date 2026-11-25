/**
 * Taking what a signal holds, or panicking: `expectNext`, `unwrapNext`,
 * `unwrapNextOr`, `unwrapNextOrElse`; `expectFailed`, `unwrapFailed`; and
 * `expectPanicked`, `unwrapPanicked`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { panic } from "@sekhmet/panic/mini/core";
import type { Signal } from "./core.ts";

/**
 * Takes the signal's value, or panics with `message`.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal
 * @param message The panic's message when it is not `Next`
 * @returns The value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectNext, Next } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(expectNext(Next(1), "a value"), 1);
 * ```
 */
export function expectNext<T, E>(self: Signal<T, E>, message: string): T {
	return match(self)({
		Next: (value) => value,
		Done: () => panic({ message, cause: self }),
		Failed: () => panic({ message, cause: self }),
		Closed: () => panic({ message, cause: self }),
		Panicked: () => panic({ message, cause: self }),
	});
}

/**
 * Takes the signal's value, or panics.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal
 * @returns The value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Next, unwrapNext } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(unwrapNext(Next(1)), 1);
 * ```
 */
export function unwrapNext<T, E>(self: Signal<T, E>): T {
	return expectNext(self, "Signal unwrapNext failed!");
}

/**
 * Takes the signal's value, or `fallback` for a terminal.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal
 * @param fallback What a terminal gives
 * @returns The value, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done, Next, unwrapNextOr } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(unwrapNextOr(Next(1), 0), 1);
 * assertEquals(unwrapNextOr(Done<number>(), 0), 0);
 * ```
 */
export function unwrapNextOr<T, E>(self: Signal<T, E>, fallback: T): T {
	return match(self)({
		Next: (value) => value,
		Done: () => fallback,
		Failed: () => fallback,
		Closed: () => fallback,
		Panicked: () => fallback,
	});
}

/**
 * Takes the signal's value, or computes one for a terminal.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal
 * @param fallback Computes what a terminal gives
 * @returns The value, or what `fallback` computed
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, Next, unwrapNextOrElse } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(unwrapNextOrElse(Next(1), () => 0), 1);
 * assertEquals(unwrapNextOrElse(Failed<number>("x"), () => 0), 0);
 * ```
 */
export function unwrapNextOrElse<T, E>(
	self: Signal<T, E>,
	fallback: () => T,
): T {
	return match(self)({
		Next: (value) => value,
		Done: () => fallback(),
		Failed: () => fallback(),
		Closed: () => fallback(),
		Panicked: () => fallback(),
	});
}

/**
 * Takes the error the producer failed with, or panics with `message`.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal
 * @param message The panic's message when it is not `Failed`
 * @returns The error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectFailed, Failed } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(expectFailed(Failed("offline"), "an error"), "offline");
 * ```
 */
export function expectFailed<T, E>(self: Signal<T, E>, message: string): E {
	return match(self)({
		Next: () => panic({ message, cause: self }),
		Done: () => panic({ message, cause: self }),
		Failed: (error) => error,
		Closed: () => panic({ message, cause: self }),
		Panicked: () => panic({ message, cause: self }),
	});
}

/**
 * Takes the error the producer failed with, or panics.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal
 * @returns The error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, unwrapFailed } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(unwrapFailed(Failed("offline")), "offline");
 * ```
 */
export function unwrapFailed<T, E>(self: Signal<T, E>): E {
	return expectFailed(self, "Signal unwrapFailed failed!");
}

/**
 * Takes what a bug upstream threw, or panics with `message`.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal
 * @param message The panic's message when it is not `Panicked`
 * @returns What was thrown
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectPanicked, Panicked } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(expectPanicked(Panicked("bug"), "a panic"), "bug");
 * ```
 */
export function expectPanicked<T, E>(
	self: Signal<T, E>,
	message: string,
): unknown {
	return match(self)({
		Next: () => panic({ message, cause: self }),
		Done: () => panic({ message, cause: self }),
		Failed: () => panic({ message, cause: self }),
		Closed: () => panic({ message, cause: self }),
		Panicked: (payload) => payload,
	});
}

/**
 * Takes what a bug upstream threw, or panics.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The signal
 * @returns What was thrown
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panicked, unwrapPanicked } from "@sekhmet/nun/signal/mini";
 *
 * assertEquals(unwrapPanicked(Panicked("bug")), "bug");
 * ```
 */
export function unwrapPanicked<T, E>(self: Signal<T, E>): unknown {
	return expectPanicked(self, "Signal unwrapPanicked failed!");
}

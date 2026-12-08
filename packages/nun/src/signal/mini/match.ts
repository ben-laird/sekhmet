/**
 * Matching a signal exhaustively: `match`.
 *
 * @module
 */

import { type MatchArms, match as matchEnum } from "@sekhmet/enum/core/mini";
import type { Signal, SignalVariants } from "./core.ts";

/**
 * Matches a signal exhaustively, one arm per variant: `@sekhmet/enum`'s
 * `match`, typed for `Signal`. The main `Signal`'s `.match(arms)` is its
 * method form.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The signal to match
 * @returns Takes the arms and returns what the signal's arm returns
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match, Next } from "@sekhmet/nun/signal/mini";
 *
 * const described = match(Next(1))({
 * 	Next: (value) => `next ${value}`,
 * 	Ended: () => "ended",
 * });
 * assertEquals(described, "next 1");
 * ```
 */
export function match<T, R>(
	self: Signal<T, R>,
): <U>(arms: MatchArms<SignalVariants<T, R>, U>) => U {
	return matchEnum(self);
}

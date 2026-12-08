/**
 * The `Signal` class and its `Next` and `Ended` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import type { Ending } from "@/src/ending/mini/core.ts";

/**
 * The variant types for a Signal:
 * - `Next`: a value;
 * - `Ended`: the stream's end, as an `Outcome`: `Ok(end)` when nothing
 *   panicked (a channel's end is an `Ending`, `Done` or `Closed`), or
 *   `Panicked(payload)` when a bug upstream threw.
 *
 * @template T The type of the values
 * @template R The type of the end
 */
type Variants<T, R> = Split<{
	Next: [value: T];
	Ended: [outcome: Outcome<R>];
}>;

export type { Variants as SignalVariants };

/**
 * What a node delivers to its observers, in order: values, then at most
 * one end. `Next` is the primary variant, as `Ok` is `Result`'s: the bare
 * names (`map`, `unwrap`, `expect`, `unwrapOr`, `inspect`) act on it, and
 * `Ended`'s are suffixed (`mapEnded`, `unwrapEnded`, `expectEnded`).
 *
 * The end is an `Outcome<R>`, so a bug is kept apart from a clean end:
 * `Ok(end)` when nothing panicked, `Panicked(payload)` when a combinator's
 * callback or an observer upstream threw. A channel's end `R` is an
 * `Ending`: `Done` (the producer finished) or `Closed({ by })` (a view
 * severed the connection). A stream that can fail sends `Result` values,
 * and `failFast` lifts its first `Err` into the end:
 * `Ok(Err(error))`, with `R` a `Result<Ending, E>`.
 *
 * @template T The type of the values
 * @template R The type of the end, `Ending` by default
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, isDone } from "@sekhmet/nun/ending/mini";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Ended, Next, type Signal } from "@sekhmet/nun/signal/mini";
 * import { isOkAnd, Ok } from "@sekhmet/panic/outcome/mini";
 *
 * const describe = (signal: Signal<number>): string => {
 * 	return match(signal)({
 * 		Next: (value) => `next ${value}`,
 * 		Ended: (outcome) => (isOkAnd(outcome, isDone) ? "done" : "ended otherwise"),
 * 	});
 * };
 *
 * assertEquals(describe(Next(1)), "next 1");
 * assertEquals(describe(Ended(Ok(Closed({ by: "sender" })))), "ended otherwise");
 * ```
 */
export class Signal<out T, out R = Ending> extends Enum<Variants<T, R>> {
	/**
	 * Type-only, never set: the signal's value and end types, so inferring
	 * them from a subclass (main's `Signal`) reads them here first, not from
	 * the variants, where `Next` and `Ended` both hold one payload.
	 */
	declare readonly "~types"?: { readonly value: T; readonly end: R };
}

/**
 * Constructs a signal carrying a value (the `Next` variant).
 *
 * @template T The type of the value
 * @template R The type of the end it stands in for
 * @param value The value
 * @returns A `Next` signal holding `value`
 *
 * @example
 * ```ts
 * import { Next, type Signal } from "@sekhmet/nun/signal/mini";
 *
 * const signal: Signal<number> = Next(42);
 * ```
 */
export function Next<T, R = Ending>(value: T): Signal<T, R> {
	return new Signal<T, R>("Next", value);
}

/**
 * Constructs the signal that ends a stream (the `Ended` variant), holding
 * how it ended.
 *
 * @template T The type of the values it stands in for
 * @template R The type of the end, inferred from `outcome`
 * @param outcome How the stream ended: `Ok(end)`, or `Panicked(payload)`
 * @returns An `Ended` signal holding `outcome`
 *
 * @example
 * ```ts
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ended, type Signal } from "@sekhmet/nun/signal/mini";
 * import { Ok, Panicked } from "@sekhmet/panic/outcome/mini";
 *
 * const finished: Signal<number> = Ended(Ok(Done()));
 * const bug: Signal<number> = Ended(Panicked(new Error("bad mapping")));
 * ```
 */
export function Ended<T = never, R = Ending>(
	outcome: Outcome<R>,
): Signal<T, R> {
	return new Signal<T, R>("Ended", outcome);
}

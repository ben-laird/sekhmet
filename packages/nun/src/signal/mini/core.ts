/**
 * The `Signal` class, its `Next`, `Done`, `Failed`, `Closed` and `Panicked`
 * constructors, and the `Terminal` it ends with.
 *
 * @module
 */

import { type Eliminate, Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * Who severed a connection, carried by a `Closed` signal: the receiver
 * decides whether that is an error or a clean end.
 *
 * - `"sender"`: the sender closed;
 * - `"receiver"`: the receiver closed.
 *
 * A channel is never closed as a whole: `channel()` hands out only its two
 * views. To tear one down, close both, or adopt both into one `Lifetime`
 * and end that.
 */
export type Closer = "sender" | "receiver";

/**
 * What a `Closed` signal holds: who severed the connection.
 *
 * @example
 * ```ts
 * import type { Closing } from "@sekhmet/nun/signal/mini";
 *
 * const closing: Closing = { by: "sender" };
 * ```
 */
export interface Closing {
	/** Who severed the connection. */
	readonly by: Closer;
}

/**
 * The variant types for a Signal:
 * - `Next`: a value;
 * - `Done`: the producer finished, so no more values come;
 * - `Failed`: the producer failed with an error;
 * - `Closed`: the connection was severed, by the closer it names;
 * - `Panicked`: a bug upstream (a combinator's callback, or an observer
 *   further up) threw; it holds what was thrown.
 *
 * `Done` and `Failed` are stream terminals; `Closed` is the connection's;
 * `Panicked` is a bug's.
 */
type Variants<T, E> = Split<{
	Next: [value: T];
	Done: [];
	Failed: [error: E];
	Closed: [closing: Closing];
	Panicked: [payload: unknown];
}>;

export type { Variants as SignalVariants };

/**
 * What a node delivers to its observers, in order: values, then at most one
 * terminal. Match it exhaustively with `match` from `@sekhmet/enum/core`,
 * so the `Closed` case is never forgotten.
 *
 * Its error type `E` is what a `Failed` holds. It defaults to `never`: a
 * stream that can't fail, whose `Failed` arm is never reached.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Closed, Next, type Signal } from "@sekhmet/nun/signal/mini";
 *
 * const describe = (signal: Signal<number, Error>): string =>
 * 	match(signal)({
 * 		Next: (value) => `next ${value}`,
 * 		Done: () => "done",
 * 		Failed: (error) => `failed: ${error.message}`,
 * 		Closed: ({ by }) => `closed by ${by}`,
 * 		Panicked: () => "panicked",
 * 	});
 *
 * assertEquals(describe(Next(1)), "next 1");
 * assertEquals(describe(Closed({ by: "sender" })), "closed by sender");
 * ```
 */
export class Signal<out T, out E = never> extends Enum<Variants<T, E>> {}

/**
 * A signal that ends a stream: `Done`, `Failed`, `Closed` or `Panicked`,
 * never `Next`.
 * It holds no value, so it fits a signal of any value type with the same
 * error type.
 *
 * @template E The type of the error a failure holds
 *
 * @example
 * ```ts
 * import { Done, isTerminal, type Signal, type Terminal } from "@sekhmet/nun/signal/mini";
 *
 * const signal: Signal<number> = Done();
 * if (isTerminal(signal)) {
 * 	const terminal: Terminal = signal;
 * }
 * ```
 */
export type Terminal<E = never> = Enum<Eliminate<Variants<never, E>, "Next">> &
	Signal<never, E>;

/**
 * Constructs a signal carrying a value (the `Next` variant).
 *
 * @template T The type of the value
 * @template E The type of the error a failure would hold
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
export function Next<T, E = never>(value: T): Signal<T, E> {
	return new Signal<T, E>("Next", value);
}

/**
 * Constructs the signal that the producer finished (the `Done` variant).
 *
 * @template T The type of the values it stands in for
 * @template E The type of the error a failure would hold
 * @returns A `Done` signal
 *
 * @example
 * ```ts
 * import { Done, type Signal } from "@sekhmet/nun/signal/mini";
 *
 * const signal: Signal<number> = Done();
 * ```
 */
export function Done<T = never, E = never>(): Signal<T, E> {
	return new Signal<T, E>("Done");
}

/**
 * Constructs the signal that the producer failed (the `Failed` variant).
 *
 * @param error What it failed with
 * @template T The type of the values it stands in for
 * @template E The type of the error, inferred from `error`
 * @returns A `Failed` signal
 *
 * @example
 * ```ts
 * import { Failed, type Signal } from "@sekhmet/nun/signal/mini";
 *
 * const signal: Signal<number, Error> = Failed(new Error("offline"));
 * ```
 */
export function Failed<T = never, E = unknown>(error: E): Signal<T, E> {
	return new Signal<T, E>("Failed", error);
}

/**
 * Constructs the signal that a connection was severed (the `Closed`
 * variant).
 *
 * @param closing Who severed it
 * @template T The type of the values it stands in for
 * @template E The type of the error a failure would hold
 * @returns A `Closed` signal
 *
 * @example
 * ```ts
 * import { Closed, type Signal } from "@sekhmet/nun/signal/mini";
 *
 * const signal: Signal<number> = Closed({ by: "receiver" });
 * ```
 */
export function Closed<T = never, E = never>(closing: Closing): Signal<T, E> {
	return new Signal<T, E>("Closed", closing);
}

/**
 * Constructs the signal that a bug upstream threw (the `Panicked` variant):
 * a combinator's callback panicked, so the combinator reported it and
 * stopped. It is never an expected failure, so it holds no `E`.
 *
 * @template T The type of the values it stands in for
 * @template E The type of the error a failure would hold
 * @param payload What was thrown
 * @returns A `Panicked` signal holding `payload`
 *
 * @example
 * ```ts
 * import { Panicked, type Signal } from "@sekhmet/nun/signal/mini";
 *
 * const signal: Signal<number> = Panicked(new Error("bad mapping"));
 * ```
 */
export function Panicked<T = never, E = never>(payload: unknown): Signal<T, E> {
	return new Signal<T, E>("Panicked", payload);
}

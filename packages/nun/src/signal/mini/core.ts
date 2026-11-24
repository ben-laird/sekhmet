/**
 * The `Signal` class, its `Next`, `Done`, `Failed` and `Closed`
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
 * - `"receiver"`: the receiver closed;
 * - `"channel"`: the channel was disposed. Nothing in this version
 *   disposes a channel, since `channel()` hands out only its two views; the
 *   name is reserved for it.
 */
export type Closer = "channel" | "sender" | "receiver";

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
 * - `Closed`: the connection was severed, by the closer it names.
 *
 * `Done` and `Failed` are stream terminals; `Closed` is the connection's.
 */
type Variants<T> = Split<{
	Next: [value: T];
	Done: [];
	Failed: [error: unknown];
	Closed: [closing: Closing];
}>;

export type { Variants as SignalVariants };

/**
 * What a node delivers to its observers, in order: values, then at most one
 * terminal. Match it exhaustively with `match` from `@sekhmet/enum/core`,
 * so the `Closed` case is never forgotten.
 *
 * @template T The type of the values
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Closed, Next, type Signal } from "@sekhmet/nun/signal/mini";
 *
 * const describe = (signal: Signal<number>): string =>
 * 	match(signal)({
 * 		Next: (value) => `next ${value}`,
 * 		Done: () => "done",
 * 		Failed: (error) => `failed: ${String(error)}`,
 * 		Closed: ({ by }) => `closed by ${by}`,
 * 	});
 *
 * assertEquals(describe(Next(1)), "next 1");
 * assertEquals(describe(Closed({ by: "sender" })), "closed by sender");
 * ```
 */
export class Signal<out T> extends Enum<Variants<T>> {}

/**
 * A signal that ends a stream: `Done`, `Failed` or `Closed`, never `Next`.
 * It holds no value, so it fits a signal of any type.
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
export type Terminal = Enum<Eliminate<Variants<never>, "Next">> & Signal<never>;

/**
 * Constructs a signal carrying a value (the `Next` variant).
 *
 * @template T The type of the value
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
export function Next<T>(value: T): Signal<T> {
	return new Signal<T>("Next", value);
}

/**
 * Constructs the signal that the producer finished (the `Done` variant).
 *
 * @template T The type of the values it stands in for
 * @returns A `Done` signal
 *
 * @example
 * ```ts
 * import { Done, type Signal } from "@sekhmet/nun/signal/mini";
 *
 * const signal: Signal<number> = Done();
 * ```
 */
export function Done<T = never>(): Signal<T> {
	return new Signal<T>("Done");
}

/**
 * Constructs the signal that the producer failed (the `Failed` variant).
 *
 * @param error What it failed with
 * @template T The type of the values it stands in for
 * @returns A `Failed` signal
 *
 * @example
 * ```ts
 * import { Failed, type Signal } from "@sekhmet/nun/signal/mini";
 *
 * const signal: Signal<number> = Failed(new Error("offline"));
 * ```
 */
export function Failed<T = never>(error: unknown): Signal<T> {
	return new Signal<T>("Failed", error);
}

/**
 * Constructs the signal that a connection was severed (the `Closed`
 * variant).
 *
 * @param closing Who severed it
 * @template T The type of the values it stands in for
 * @returns A `Closed` signal
 *
 * @example
 * ```ts
 * import { Closed, type Signal } from "@sekhmet/nun/signal/mini";
 *
 * const signal: Signal<number> = Closed({ by: "receiver" });
 * ```
 */
export function Closed<T = never>(closing: Closing): Signal<T> {
	return new Signal<T>("Closed", closing);
}

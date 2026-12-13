/**
 * `signal`: a writable cell, the source every reactive graph starts from.
 *
 * @module
 */

import { channel } from "@sekhmet/nun";
import type { SignalCell } from "./cell.ts";
import { peek, read, write } from "./graph.ts";
import { type Realm, type RealmState, stateOf } from "./realm.ts";

/**
 * Whether two values are the same for change detection: a write, or a
 * recompute, of an equal value changes nothing downstream.
 *
 * @template T The type of the values
 */
export type Equals<T> = (previous: T, next: T) => boolean;

/**
 * A value you can read, and that tells whatever reads it when it changes.
 *
 * @template T The type of the value
 */
export interface ReadonlySignal<out T> {
	/**
	 * Reads the value, up to date. Inside a memo's compute or an effect's
	 * run, the read is tracked: a change re-runs that computation.
	 *
	 * @returns The value
	 */
	get(): T;
	/**
	 * Reads the value, up to date, without tracking it.
	 *
	 * @returns The value
	 */
	peek(): T;
}

/**
 * A value you can read and write: the source of a reactive graph.
 *
 * @template T The type of the value
 */
export interface Signal<in out T> extends ReadonlySignal<T> {
	/**
	 * Writes the value. An equal value (by the signal's `equals`) changes
	 * nothing. Otherwise every computation that read it is marked, and once
	 * the outermost write or `batch` returns, the effects that depend on it
	 * run, each once.
	 *
	 * @param value The new value
	 * @throws {Panic} `atum/WriteInMemo` inside a memo's compute
	 */
	set(value: T): void;
	/**
	 * Writes the value computed from the current one, as `set` does.
	 *
	 * @param step Computes the new value from the current one
	 * @throws {Panic} `atum/WriteInMemo` inside a memo's compute
	 */
	update(step: (previous: T) => T): void;
}

/** What a signal is made of. */
export interface SignalOptions<T> {
	/** The realm it belongs to. */
	readonly realm: Realm;
	/** Its first value. */
	readonly initial: T;
	/** When a write changes nothing; `Object.is` by default. */
	readonly equals?: Equals<T>;
}

/**
 * Makes a signal: a writable cell holding `initial`.
 *
 * @template T The type of the value
 * @param options The realm, the first value, and the equality
 * @returns The signal
 *
 * @example
 * ```ts
 * import { realm, signal } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const count = signal({ realm: world, initial: 1 });
 *
 * count.update((n) => n + 1);
 * assertEquals(count.get(), 2);
 * ```
 */
export function signal<T>({
	realm,
	initial,
	equals = Object.is,
}: SignalOptions<T>): Signal<T> {
	const cell = signalCell({ state: stateOf(realm), initial, equals });
	return {
		get: () => read(cell),
		peek: () => peek(cell),
		set: (value) => write({ cell, value }),
		update: (step) => write({ cell, value: step(cell.value) }),
	};
}

/**
 * Internal: builds a signal's cell, the plain record {@linkcode signal}
 * reads and writes through. Tests use it to count its observers.
 *
 * @template T The type of the value
 * @param options The realm's state, the first value, and the equality
 * @returns The cell
 */
export function signalCell<T>({
	state,
	initial,
	equals,
}: {
	readonly state: RealmState;
	readonly initial: T;
	readonly equals: Equals<T>;
}): SignalCell<T> {
	return {
		kind: "signal",
		realm: state,
		value: initial,
		version: 0,
		marks: channel<void>({ panics: state.panics }),
		equals,
	};
}

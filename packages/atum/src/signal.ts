/**
 * `signal`: a writable cell, the source every reactive graph starts from.
 *
 * @module
 */

import { channel, type GraphNode } from "@sekhmet/nun";
import type { Cell, SignalCell } from "./cell.ts";
import { peek, read, write } from "./graph.ts";
import { type Realm, type RealmState, stateOf } from "./realm.ts";

// Read once at load, so a later patch can't skip the freeze (access tiers, rule 7)
const { freeze } = Object;

/**
 * Whether two values are the same for change detection: a write, or a
 * recompute, of an equal value changes nothing downstream.
 *
 * @template T The type of the values
 */
export type Equals<T> = (previous: T, next: T) => boolean;

/**
 * The read-only half of a signal, and what a memo hands out: a value you
 * can read, and that tells whatever reads it when it changes. Covariant: a
 * `SignalReader<Cat>` is a `SignalReader<Animal>`.
 *
 * @template T The type of the value
 */
export interface SignalReader<out T> {
	/**
	 * What you read about the cell, never what you do to it: its `node()`
	 * in nun's event graph. Set once as the reader is built.
	 */
	readonly meta: SignalMeta;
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
 * What a {@linkcode SignalReader} tells about its cell, read-only.
 */
export interface SignalMeta {
	/**
	 * The cell's node in nun's event graph: a read-only main `GraphNode` handle
	 * of the channel its change marks travel on, a representation of it,
	 * never a way in. Each computation that reads the cell now is one of
	 * its `listeners()`, a `Subscriber()` (atum's edges are subscriptions),
	 * so a test can count them; its `label` is the cell's.
	 *
	 * @returns The node's handle
	 */
	readonly node: () => GraphNode;
}

/**
 * The write-only half of a signal: who holds it may change the value.
 * Contravariant in what it accepts: a `SignalWriter<Animal>` writes cats,
 * so it is a `SignalWriter<Cat, Animal>`.
 *
 * @template T The type of the values it accepts
 * @template P The type `update`'s step sees as the current value; the
 *   signal's own type, unless the writer was narrowed
 */
export interface SignalWriter<in T, out P = T> {
	/**
	 * Writes the value. An equal value (by the signal's `equals`) changes
	 * nothing. Otherwise every computation that read it is marked, and once
	 * the write returns (inside a transaction, once the outermost commits),
	 * the effects that depend on it run, each once. Inside a transaction the
	 * write is tentative, and a rollback puts the value back.
	 *
	 * @param value The new value
	 * @throws {Panic} `atum/WriteInMemo` inside a memo's compute
	 */
	set(value: T): void;
	/**
	 * Writes the value computed from the current one, as `set` does. It
	 * reads the current value untracked.
	 *
	 * @param step Computes the new value from the current one
	 * @throws {Panic} `atum/WriteInMemo` inside a memo's compute
	 */
	update(step: (previous: P) => T): void;
}

/**
 * What `signal` hands out: its two halves, each given to whoever needs it.
 *
 * @template T The type of the value
 */
export interface SignalPair<T> {
	/** The read-only half. */
	readonly reader: SignalReader<T>;
	/** The write-only half. */
	readonly writer: SignalWriter<T>;
}

/** What a signal is made of. */
export interface SignalOptions<T> {
	/** The realm it belongs to. */
	readonly realm: Realm;
	/** Its first value. */
	readonly initial: T;
	/** When a write changes nothing; `Object.is` by default. */
	readonly equals?: Equals<T>;
	/**
	 * What its nun node is called in the event graph, its
	 * `meta.node().label`, for devtools and tests; none by default.
	 */
	readonly label?: string | undefined;
}

/**
 * Makes a signal: a writable cell holding `initial`, handed out as a
 * reader and a writer. The pair, the reader, the writer and the reader's
 * `meta` are frozen, so no holder can swap a method for everyone else.
 *
 * @template T The type of the value
 * @param options The realm, the first value, the equality, and an
 *   optional label for its node in the event graph
 * @returns The signal's reader and writer
 *
 * @example
 * ```ts
 * import { realm, signal } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const { reader, writer } = signal({ realm: world, initial: 1 });
 *
 * writer.update((n) => n + 1);
 * assertEquals(reader.get(), 2);
 * ```
 */
export function signal<T>({
	realm,
	initial,
	equals = Object.is,
	label,
}: SignalOptions<T>): SignalPair<T> {
	const cell = signalCell({ state: stateOf(realm), initial, equals, label });
	const reader: SignalReader<T> = freeze({
		get: () => read(cell),
		peek: () => peek(cell),
		meta: metaOf(cell),
	});
	const writer: SignalWriter<T> = freeze({
		set: (value: T) => write({ cell, value }),
		update: (step: (previous: T) => T) => {
			write({ cell, value: step(cell.value) });
		},
	});
	return freeze({ reader, writer });
}

/**
 * Internal: a reader's `meta`, built once over its cell, frozen.
 *
 * @param cell The cell
 * @returns What the reader tells about it
 */
export function metaOf(cell: Cell): SignalMeta {
	return freeze({ node: () => cell.marks.receiver.meta.node() });
}

/**
 * Internal: builds a signal's cell, the plain record {@linkcode signal}'s
 * reader and writer go through. Tests use it to count its observers.
 *
 * @template T The type of the value
 * @param options The realm's state, the first value, the equality, and
 *   its node's label
 * @returns The cell
 */
export function signalCell<T>({
	state,
	initial,
	equals,
	label,
}: {
	readonly state: RealmState;
	readonly initial: T;
	readonly equals: Equals<T>;
	readonly label?: string | undefined;
}): SignalCell<T> {
	return {
		kind: "signal",
		realm: state,
		value: initial,
		version: 0,
		marks: channel<void>({ panics: state.panics, label }),
		equals,
	};
}

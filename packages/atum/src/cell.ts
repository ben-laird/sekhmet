/**
 * Internal: the records the reactive graph is made of. Each cell's state is
 * a plain record (value, version and, for a memo, its cache, sources and
 * color), so it can be read or snapshotted without running anything.
 *
 * @module
 */

import type { Option } from "@sekhmet/enum/option";
import type { Receiver, Sender, Subscription } from "@sekhmet/nun";
import type { RealmState } from "./realm.ts";

/**
 * What a change mark makes its reader: `Dirty` when a signal it read
 * changed (it must recompute), `Check` when a memo it read may have
 * (it must ask that memo first).
 */
export type Mark = "Check" | "Dirty";

/**
 * A computation's color: `Clean` (up to date), or the strongest mark it
 * heard since it last ran.
 */
export type Color = "Clean" | Mark;

/** A cell's change channel: a nun node carrying `void` marks, never values. */
export interface Marks {
	/** Sends one mark to every reader subscribed to the cell. */
	readonly sender: Sender<void>;
	/** What a reader subscribes to; its subscription is the edge. */
	readonly receiver: Receiver<void>;
}

/**
 * A writable cell: its value, and a version that ticks on every change.
 *
 * @template T The type of the value
 */
export interface SignalCell<T> {
	/** Tells a signal from a memo. */
	readonly kind: "signal";
	/** The realm it belongs to. */
	readonly realm: RealmState;
	/** The current value. */
	value: T;
	/** Ticks each time a write changes the value. */
	version: number;
	/** Where it sends a mark when it changes. */
	readonly marks: Marks;
	/** Whether a write of `next` would change nothing. */
	equals(previous: T, next: T): boolean;
}

/**
 * What a memo's compute settled: an `Outcome`'s two variants as a plain
 * record, read on every cached read with one property check and no call.
 *
 * @template T The type of the value
 */
export type Settled<T> =
	| { readonly kind: "Ok"; readonly value: T }
	| { readonly kind: "Panicked"; readonly payload: unknown };
// {}

/**
 * A derived cell: its cached outcome (a value, or the panic its compute
 * threw), a version that ticks when a recompute changes it, and the
 * computation that reads its sources.
 *
 * @template T The type of the value
 */
export interface MemoCell<T> {
	/** Tells a memo from a signal. */
	readonly kind: "memo";
	/** The realm it belongs to. */
	readonly realm: RealmState;
	/**
	 * What the last compute settled: `Ok` with its value, or `Panicked` with
	 * the panic it threw, reported once; `undefined` before the first
	 * compute, and after a throw that escaped the realm's boundary.
	 */
	cache: Settled<T> | undefined;
	/** Ticks each time a recompute changes the outcome. */
	version: number;
	/** Its sources, color and attachment. */
	readonly computation: Computation;
	/** The write clock when it last validated while detached; -1 when stale. */
	validatedAt: number;
	/** Whether it is computing now: reading itself then is a cycle. */
	computing: boolean;
	/**
	 * Whether it is validating now: a compute reading it then is a cycle,
	 * and validation reaching it again returns its cache.
	 */
	validating: boolean;
	/**
	 * The edges read from it while it was computing or validating (a cycle),
	 * which take its version once its refresh settles.
	 */
	readonly cycle: Edge[];
	/**
	 * Whether an owner keeps it attached with no observer: an eager memo,
	 * until its owner ends it.
	 */
	pinned: boolean;
	/**
	 * Whether it has forwarded a mark its readers haven't pulled yet: it
	 * forwards one mark, then nothing until a read refreshes it.
	 */
	forwarded: boolean;
	/** Where it forwards a mark to its own readers. */
	readonly marks: Marks;
	/** Computes the value from the previous one. */
	compute(previous: Option<T>): T;
	/** Whether a recompute to `next` changed nothing. */
	equals(previous: T, next: T): boolean;
}

/** Anything a computation can read: a signal or a memo. */
export type Cell = SignalCell<unknown> | MemoCell<unknown>;

/**
 * One source a computation read, the version it saw, and, while the
 * computation is attached, the nun subscription that is the edge.
 */
export interface Edge {
	/** The cell read. */
	readonly source: Cell;
	/** The source's version when it was last read. */
	version: number;
	/** The edge, while attached. */
	subscription: Subscription | undefined;
}

/** A memo's or an effect's reading side. */
export interface Computation {
	/** `Clean`, or the strongest mark heard since it last ran. */
	color: Color;
	/** Whether it holds subscriptions to its sources (it is observed). */
	attached: boolean;
	/** Its sources, in the order it last read them. */
	edges: Edge[];
	/** Its edges by source, for deduplication. */
	readonly bySource: Map<Cell, Edge>;
	/** Hears a mark from one of its sources. */
	readonly mark: (mark: Mark) => void;
}

/**
 * Internal: an update's commit, pure, then applied.
 *
 * - **Prepare** builds the next tree from the drafts, freezing each new
 *   node, and lists the records that move to a new node and the cells
 *   whose (node, key) changed. It changes nothing a reader can see, so a
 *   panic here (a hole, a cycle) commits nothing.
 * - **Apply** runs inside a `hold`: each record moves to its new node
 *   (enlisted, under a transaction, by its own participant), then each
 *   changed cell is written through `write`, which enlists, ticks and
 *   marks. So an update flushes once, and no effect sees half of it.
 *
 * Only modified drafts are rebuilt, and each is compared only at the keys
 * that have a cell. A child node changed if its lineage did: a draft
 * placed back in its own container, or in a container rebuilt from it
 * (S21), keeps its base's record, at its first placement in key order;
 * placed elsewhere, or again, it is copied out with no lineage (S7).
 *
 * @module
 */

import { block } from "@sekhmet/primordials/scoping";
import type { SignalCell } from "../cell.ts";
import { write } from "../graph.ts";
import { notPlainData } from "../issues.ts";
import { hold, join } from "../transaction.ts";
import type { DraftState, Session } from "./draft.ts";
import { cloneData, emptyLike, isNode, put, seal } from "./plain.ts";
import { newRecord, type StoreKernel, type StoreRecord } from "./record.ts";

const { hasOwn, is } = Object;
const { isArray } = Array;
const { get: reflectGet, ownKeys } = Reflect;

/** A record moving to the node a commit built for it. */
export interface Move {
	/** The lineage. */
	readonly record: StoreRecord;
	/** Its new node. */
	readonly next: object;
}

/** What an update changes, built before anything changes. */
export interface Prepared {
	/** The records moving to new nodes, the root's among them. */
	readonly moves: readonly Move[];
	/** The cells whose (node, key) changed. */
	readonly changed: readonly SignalCell<void>[];
}

/**
 * Builds the next tree from an update's root draft, changing nothing.
 *
 * Under a transaction (`lineage`), a written node with no record yet gets
 * a new one, registered at apply: its move then enlists like any other, so
 * a view first read inside the transaction reads the node a rollback puts
 * back. Outside one nothing rolls back, and only nodes already read get
 * records.
 *
 * @param options The kernel, the root draft, and whether every written
 *   node needs a record
 * @returns What to apply, or `undefined` when nothing was written
 * @throws {Panic} `atum/NotPlainData` for a hole in an array or a cycle
 */
export function prepare({
	kernel,
	root,
	lineage,
}: {
	readonly kernel: StoreKernel;
	readonly root: DraftState;
	readonly lineage: boolean;
}): Prepared | undefined {
	if (!root.modified) return undefined;
	const moves: Move[] = [];
	const changed: SignalCell<void>[] = [];
	// Each node this commit built, to the base it continues
	const origin = new Map<object, object>();
	// The bases whose lineage a placement kept: the first placement wins
	const claimed = new Set<object>();
	const { session } = root;

	/** Builds a draft's next node, keeping its lineage. */
	const keep = (state: DraftState): object => {
		claimed.add(state.base);
		if (!state.modified) return state.base;
		const next = build({ state, child: (value) => place({ value, state }) });
		origin.set(next, state.base);
		const record = block(() => {
			const known = kernel.records.get(state.base);
			if (known !== undefined || !lineage) return known;
			return newRecord({ node: state.base, path: state.path });
		});
		if (record !== undefined) {
			moves.push({ record, next });
			compare({ record, base: state.base, next });
		}
		return next;
	};

	/** What a value in a draft's copy becomes in its next node. */
	const place = ({
		value,
		state,
	}: {
		readonly value: unknown;
		readonly state: DraftState;
	}): unknown => {
		const child = draftIn({ session, value });
		if (child === undefined) return value;
		if (child.visiting) cycle(child);
		if (isHome({ child, state }) && !claimed.has(child.base)) {
			return keep(child);
		}
		return copyOut(child);
	};

	/** Builds a fresh tree from a draft, with no lineage anywhere in it. */
	const copyOut = (state: DraftState): object => {
		return build({
			state,
			child: (value) => {
				const child = draftIn({ session, value });
				if (child !== undefined) {
					if (child.visiting) cycle(child);
					return copyOut(child);
				}
				return cloneData({ value, path: state.path });
			},
		});
	};

	/** Lists the cells of `record` whose key changed between two nodes. */
	const compare = ({
		record,
		base,
		next,
	}: {
		readonly record: StoreRecord;
		readonly base: object;
		readonly next: object;
	}): void => {
		for (const [key, cell] of record.cells) {
			if (changedAt({ base, next, key, origin })) changed.push(cell);
		}
		for (const [key, cell] of record.presence) {
			if (hasOwn(base, key) !== hasOwn(next, key)) changed.push(cell);
		}
		if (record.keys !== undefined && keysDiffer({ base, next })) {
			changed.push(record.keys);
		}
	};

	keep(root);
	return { moves, changed };
}

/**
 * Applies a prepared commit inside a hold: moves each record, enlisting
 * it under a transaction, then writes each changed cell and the commit
 * cell, so effects flush once, after the whole update.
 *
 * @param options The kernel, and what to apply
 */
export function apply({
	kernel,
	prepared,
}: {
	readonly kernel: StoreKernel;
	readonly prepared: Prepared;
}): void {
	const { state } = kernel;
	hold({
		state,
		run: () => {
			const tx = join(state);
			for (const { record, next } of prepared.moves) {
				// A record prepare made is registered for its base here
				kernel.records.set(record.current, record);
				tx?.enlist({ key: record, participant: () => recordSnapshot(record) });
				record.current = next;
				kernel.records.set(next, record);
			}
			for (const cell of prepared.changed) write({ cell, value: undefined });
			write({ cell: kernel.commit, value: undefined });
		},
	});
}

/** A record's participant: puts back the node it held. */
function recordSnapshot(record: StoreRecord): {
	readonly rollback: () => void;
} {
	const { current } = record;
	return {
		rollback: () => {
			record.current = current;
		},
	};
}

/** The draft of this update a value is, if it is one. */
function draftIn({
	session,
	value,
}: {
	readonly session: Session;
	readonly value: unknown;
}): DraftState | undefined {
	if (!isNode(value)) return undefined;
	return session.drafts.get(value);
}

/** Builds and freezes a draft's next node, each value through `child`. */
function build({
	state,
	child,
}: {
	readonly state: DraftState;
	readonly child: (value: unknown) => unknown;
}): object {
	const source = state.copy ?? state.base;
	state.visiting = true;
	try {
		const next = emptyLike(source);
		for (const key of ownKeys(source)) {
			if (typeof key === "symbol") continue;
			const value: unknown = reflectGet(source, key);
			if (key === "length" && isArray(source)) {
				put({ node: next, key, value });
				continue;
			}
			put({ node: next, key, value: child(value) });
		}
		return seal({ node: next, path: state.path });
	} finally {
		state.visiting = false;
	}
}

/** Whether a draft sits in its own container: its parent, or one rebuilt from it. */
function isHome({
	child,
	state,
}: {
	readonly child: DraftState;
	readonly state: DraftState;
}): boolean {
	if (child.parent === state) return true;
	return state.continues !== undefined && child.parent === state.continues;
}

/** Panics for a draft placed inside itself. */
function cycle(state: DraftState): never {
	return notPlainData({ path: state.path, found: "a cycle" });
}

/**
 * Whether `key` changed between a base node and its next one: present on
 * one side only, a leaf that isn't `Object.is` the same, or a child node
 * of another lineage.
 */
function changedAt({
	base,
	next,
	key,
	origin,
}: {
	readonly base: object;
	readonly next: object;
	readonly key: string;
	readonly origin: ReadonlyMap<object, object>;
}): boolean {
	const had = hasOwn(base, key);
	if (had !== hasOwn(next, key)) return true;
	if (!had) return false;
	const before: unknown = reflectGet(base, key);
	const after: unknown = reflectGet(next, key);
	if (isNode(before) && isNode(after)) {
		return (origin.get(after) ?? after) !== before;
	}
	return !is(before, after);
}

/** Whether an object's keys, in order, differ between two nodes. */
function keysDiffer({
	base,
	next,
}: {
	readonly base: object;
	readonly next: object;
}): boolean {
	const before = ownKeys(base);
	const after = ownKeys(next);
	if (before.length !== after.length) return true;
	return before.some((key, index) => key !== after[index]);
}

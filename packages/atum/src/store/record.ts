/**
 * Internal: a store's kernel, and the records its nodes are tracked by.
 *
 * A record is one node's lineage: the node it holds now, the cells made
 * for its keys, and its view. A copy-on-write copy inherits its base's
 * record, so a view and its cells stay the same across edits, and follow
 * an item that moves within its list. Cells are value-less signal cells,
 * made on the first tracked read and kept while their record lives.
 *
 * The kernel lives in `store()`'s closure and on nothing a caller can
 * reach (access tiers).
 *
 * @module
 */

import type { SignalCell } from "../cell.ts";
import { track } from "../edges.ts";
import type { RealmState } from "../realm.ts";
import { signalCell } from "../signal.ts";
import { childPath } from "./plain.ts";

const { isArray } = Array;

/** One node's lineage: what it holds now, its cells and its view. */
export interface StoreRecord {
	/** The frozen node this lineage holds now. */
	current: object;
	/** A cell per key read inside a computation, made on that first read. */
	readonly cells: Map<string, SignalCell<void>>;
	/** A cell per key asked about with `in`, which ticks when it comes or goes. */
	readonly presence: Map<string, SignalCell<void>>;
	/** The cell for an object's set of keys; an array uses its `length`. */
	keys: SignalCell<void> | undefined;
	/** The read-only view of this lineage, made on first need. */
	view: object | undefined;
	/** The path this lineage was first read through, from `$`. */
	readonly path: string;
}

/** What one store holds, which no public path reaches. */
export interface StoreKernel {
	/** The realm's state. */
	readonly state: RealmState;
	/** The store's label, which its cells' labels start with. */
	readonly label: string | undefined;
	/** Each node's record, by the node; a copy maps to its base's. */
	readonly records: WeakMap<object, StoreRecord>;
	/** Each view's record, by the view. */
	readonly views: WeakMap<object, StoreRecord>;
	/** The root's record, whose `current` is the snapshot. */
	readonly root: StoreRecord;
	/** The cell an update that changed the tree writes: the commit channel. */
	readonly commit: SignalCell<void>;
	/** Whether an update's recipe is running now. */
	updating: boolean;
}

/** A store cell's equality: never equal, so every write marks. */
function neverEqual(): boolean {
	return false;
}

/**
 * A value-less cell: its version and marks are all a store uses.
 *
 * @param options The realm's state, and the cell's label
 * @returns The cell
 */
export function storeCell({
	state,
	label,
}: {
	readonly state: RealmState;
	readonly label: string | undefined;
}): SignalCell<void> {
	return signalCell<void>({
		state,
		initial: undefined,
		equals: neverEqual,
		label,
	});
}

/**
 * A node's record, made when the node has none yet. The path is asked for
 * only then, so a read of a known node computes nothing.
 *
 * @param options The kernel, the node, and the path it is read through
 * @returns The record
 */
export function recordOf({
	kernel,
	node,
	pathOf,
}: {
	readonly kernel: StoreKernel;
	readonly node: object;
	readonly pathOf: () => string;
}): StoreRecord {
	const known = kernel.records.get(node);
	if (known !== undefined) return known;
	const record = newRecord({ node, path: pathOf() });
	kernel.records.set(node, record);
	return record;
}

/**
 * A new record for a node, registered nowhere yet.
 *
 * @param options The node, and the path it is first met at
 * @returns The record, with no cells and no view
 */
export function newRecord({
	node,
	path,
}: {
	readonly node: object;
	readonly path: string;
}): StoreRecord {
	return {
		current: node,
		cells: new Map(),
		presence: new Map(),
		keys: undefined,
		view: undefined,
		path,
	};
}

/**
 * Tracks a read of `key` on a record by the computation running now, if
 * any, making the key's cell on its first tracked read. An untracked read
 * makes nothing.
 *
 * @param options The kernel, the record, and the key read
 */
export function trackKey({
	kernel,
	record,
	key,
}: {
	readonly kernel: StoreKernel;
	readonly record: StoreRecord;
	readonly key: string;
}): void {
	const { run } = kernel.state.frame;
	if (run === undefined) return;
	track({
		run,
		source: cellAt({ kernel, cells: record.cells, record, key, suffix: "" }),
	});
}

/**
 * Tracks an `in` of `key` on a record by the computation running now, if
 * any: its presence cell, which a commit writes only when the key comes
 * or goes, never for a change of its value.
 *
 * @param options The kernel, the record, and the key asked about
 */
export function trackPresence({
	kernel,
	record,
	key,
}: {
	readonly kernel: StoreKernel;
	readonly record: StoreRecord;
	readonly key: string;
}): void {
	const { run } = kernel.state.frame;
	if (run === undefined) return;
	track({
		run,
		source: cellAt({
			kernel,
			cells: record.presence,
			record,
			key,
			suffix: "{in}",
		}),
	});
}

/**
 * Tracks a read of a record's set of keys (an array's `length`) by the
 * computation running now, if any.
 *
 * @param options The kernel, and the record
 */
export function trackKeys({
	kernel,
	record,
}: {
	readonly kernel: StoreKernel;
	readonly record: StoreRecord;
}): void {
	if (isArray(record.current)) {
		trackKey({ kernel, record, key: "length" });
		return;
	}
	const { run } = kernel.state.frame;
	if (run === undefined) return;
	if (record.keys === undefined) {
		record.keys = storeCell({
			state: kernel.state,
			label: labelOf({ kernel, path: `${record.path}.{keys}` }),
		});
	}
	track({ run, source: record.keys });
}

/** A key's cell in one of a record's maps, made on first ask. */
function cellAt({
	kernel,
	cells,
	record,
	key,
	suffix,
}: {
	readonly kernel: StoreKernel;
	readonly cells: Map<string, SignalCell<void>>;
	readonly record: StoreRecord;
	readonly key: string;
	readonly suffix: string;
}): SignalCell<void> {
	const known = cells.get(key);
	if (known !== undefined) return known;
	const path = childPath({
		path: record.path,
		key,
		inArray: isArray(record.current),
	});
	const cell = storeCell({
		state: kernel.state,
		label: labelOf({ kernel, path: `${path}${suffix}` }),
	});
	cells.set(key, cell);
	return cell;
}

/**
 * A cell's label: the store's label, then the path after `$`
 * (`shop.cart.items[2].qty`), or none for a store with no label.
 *
 * @param options The kernel, and the path from `$`
 * @returns The label, or `undefined`
 */
export function labelOf({
	kernel,
	path,
}: {
	readonly kernel: StoreKernel;
	readonly path: string;
}): string | undefined {
	if (kernel.label === undefined) return undefined;
	return `${kernel.label}${path.slice(1)}`;
}

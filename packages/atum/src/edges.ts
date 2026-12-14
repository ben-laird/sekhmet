/**
 * Internal: the source map, the one place atum touches nun's graph. An edge
 * exists exactly when a nun subscription does: subscribing to a cell's
 * marks adds it, closing the subscription removes it.
 *
 * Everything here goes through nun's public API (`subscribe`, `close`,
 * `meta.audience().observers()`). If nun exposes its event graph (#344),
 * this module is the seam that could read edges from nun instead.
 *
 * Inside a transaction (`transaction.ts`), a subscription it opens gets an
 * undo entry that closes it, a close waits for the commit, and a memo
 * enlists its own state, sources included, before a mark or a refresh
 * changes it.
 *
 * @module
 */

import type { Subscription } from "@sekhmet/nun";
import type { Cell, Computation, Edge, Mark, MemoCell } from "./cell.ts";
import { joinGraph } from "./transaction.ts";

/** One run of a computation, collecting the sources it reads in order. */
export interface Run {
	/** The computation running. */
	readonly reader: Computation;
	/** The sources read so far, in order, deduplicated. */
	readonly edges: Edge[];
	/** The sources read so far, for deduplication. */
	readonly seen: Set<Cell>;
}

/**
 * Starts collecting a computation's reads.
 *
 * @param reader The computation about to run
 * @returns The run
 */
export function beginRun(reader: Computation): Run {
	return { reader, edges: [], seen: new Set() };
}

/**
 * Records a read of `source` in `run`: the version it saw, and, if the
 * reader is attached and the source is new, a subscription to its marks,
 * made now, so a write later in the same run reaches the reader.
 *
 * @param options The run, and the cell it read
 */
export function track({
	run,
	source,
}: {
	readonly run: Run;
	readonly source: Cell;
}): void {
	if (run.seen.has(source)) return;
	run.seen.add(source);
	const { reader } = run;
	const known = reader.bySource.get(source);
	if (known !== undefined) {
		known.version = source.version;
		run.edges.push(known);
		inCycle({ edge: known, source });
		return;
	}
	const edge: Edge = {
		source,
		version: source.version,
		subscription: undefined,
	};
	reader.bySource.set(source, edge);
	if (reader.attached) subscribe({ edge, reader });
	run.edges.push(edge);
	inCycle({ edge, source });
}

/**
 * Hands an edge read from a memo still refreshing (a cycle, which panicked
 * with `atum/CircularMemo`) to that memo, which gives it its settled version.
 */
function inCycle({
	edge,
	source,
}: {
	readonly edge: Edge;
	readonly source: Cell;
}): void {
	if (source.kind !== "memo") return;
	if (source.computing || source.validating) source.cycle.push(edge);
}

/**
 * Ends a run that returned: its reads become the computation's sources,
 * and each source it no longer read loses its edge. New sources were
 * subscribed as they were read, so a kept source never drops to zero
 * observers.
 *
 * @param run The run
 */
export function endRun(run: Run): void {
	const { reader } = run;
	for (const edge of reader.edges) {
		if (run.seen.has(edge.source)) continue;
		reader.bySource.delete(edge.source);
		unsubscribe(edge);
	}
	reader.edges = run.edges;
	closeIfDetached(reader);
}

/**
 * Ends a run that threw: the computation keeps every source it had and
 * every source it read, so whatever it may depend on still reaches it.
 *
 * @param run The run
 */
export function abandonRun(run: Run): void {
	const { reader } = run;
	const kept = reader.edges.filter((edge) => !run.seen.has(edge.source));
	reader.edges = [...run.edges, ...kept];
	closeIfDetached(reader);
}

/**
 * Closes the edges a run subscribed to if its reader detached while it ran
 * (an effect that ended its own owner): detaching closed only the edges it
 * had before the run.
 */
function closeIfDetached(reader: Computation): void {
	if (reader.attached) return;
	for (const edge of reader.edges) unsubscribe(edge);
}

/**
 * Subscribes a computation to all its sources: it is observed now.
 *
 * @param reader The computation
 */
export function attach(reader: Computation): void {
	reader.attached = true;
	for (const edge of reader.edges) subscribe({ edge, reader });
}

/**
 * Closes all a computation's edges, keeping its sources and the versions
 * it saw.
 *
 * @param reader The computation
 */
export function detach(reader: Computation): void {
	reader.attached = false;
	for (const edge of reader.edges) unsubscribe(edge);
}

/**
 * Enlists a memo in the open transaction, if any, before it changes: its
 * cache, version, color, flags and sources, with the version each source
 * had and the subscription each held, so a rollback puts it back exactly.
 * Restoring the cache with the version is what keeps a version a later
 * write reuses from serving a value the rollback undid.
 *
 * @param cell The memo about to change
 */
export function journalMemo(cell: MemoCell<unknown>): void {
	const tx = joinGraph(cell.realm);
	tx?.enlist({ key: cell, participant: () => memoSnapshot(cell) });
}

/** A memo's participant: puts back everything a transaction may change. */
function memoSnapshot(cell: MemoCell<unknown>): {
	readonly rollback: () => void;
} {
	const { cache, version, validatedAt, forwarded } = cell;
	const restoreComputation = snapshot(cell.computation);
	return {
		rollback: () => {
			cell.cache = cache;
			cell.version = version;
			cell.validatedAt = validatedAt;
			cell.forwarded = forwarded;
			restoreComputation();
		},
	};
}

/**
 * Snapshots a computation's color, attachment and sources, and returns
 * what restores them. The subscriptions a transaction closed are still
 * open (their closes wait for the commit), so restoring the field is
 * enough; the ones it opened close through their own undo entries.
 */
function snapshot(reader: Computation): () => void {
	const { color, attached } = reader;
	const saved = reader.edges.map((edge) => {
		return { edge, version: edge.version, subscription: edge.subscription };
	});
	return () => {
		reader.color = color;
		reader.attached = attached;
		reader.edges = saved.map(({ edge }) => edge);
		reader.bySource.clear();
		for (const { edge, version, subscription } of saved) {
			edge.version = version;
			edge.subscription = subscription;
			reader.bySource.set(edge.source, edge);
		}
	};
}

/**
 * Subscribes `reader` to `edge`'s source; a memo's first observer attaches
 * it. Inside a transaction, an undo entry closes the subscription again.
 */
function subscribe({
	edge,
	reader,
}: {
	readonly edge: Edge;
	readonly reader: Computation;
}): void {
	const { source } = edge;
	const tx = joinGraph(source.realm);
	const first = source.marks.receiver.meta.audience().observers() === 0;
	// A changed signal must be recomputed from; a memo may not have changed
	const mark: Mark = source.kind === "signal" ? "Dirty" : "Check";
	const subscription = source.marks.receiver.subscribe((signal) => {
		if (signal.isNext()) reader.mark(mark);
	});
	edge.subscription = subscription;
	tx?.onRollback(() => {
		subscription.close();
		if (edge.subscription === subscription) edge.subscription = undefined;
	});
	// An eager memo is attached with no observer, and up to date on its own
	if (first && source.kind === "memo" && !source.computation.attached) {
		journalMemo(source);
		attach(source.computation);
		// Read just now, so up to date until the next mark
		source.computation.color = "Clean";
		source.forwarded = false;
	}
}

/**
 * Closes `edge`. Inside a transaction the close waits for the commit, so a
 * rollback finds the edge still open; the edge forgets its subscription
 * now either way.
 */
function unsubscribe(edge: Edge): void {
	const { source, subscription } = edge;
	if (subscription === undefined) return;
	edge.subscription = undefined;
	if (joinGraph(source.realm) === undefined) {
		close({ source, subscription });
		return;
	}
	source.realm.journal.closes.push(() => close({ source, subscription }));
}

/** Closes a subscription to `source`; a memo that loses its last observer detaches. */
function close({
	source,
	subscription,
}: {
	readonly source: Cell;
	readonly subscription: Subscription;
}): void {
	subscription.close();
	if (source.kind === "memo") release(source);
}

/**
 * Detaches a memo that nothing observes and no owner pins, keeping its
 * cache and the versions it saw: a `Clean` one records the write clock, so
 * a read with no write since skips the pull. A memo whose only observers
 * are memos in a cycle with it detaches with that whole cycle: the cycle's
 * own edges don't keep it attached.
 *
 * @param cell The memo
 */
export function release(cell: MemoCell<unknown>): void {
	if (cell.pinned || !cell.computation.attached) return;
	if (observers(cell) === 0) {
		detachAll([cell]);
		return;
	}
	const cycle = unobservedCycle(cell);
	if (cycle !== undefined) detachAll(cycle);
}

/** How many subscriptions a cell's marks have now, its edges' and any other. */
function observers(cell: Cell): number {
	return cell.marks.receiver.meta.audience().observers();
}

/**
 * Detaches memos together: each stops being attached before any edge
 * closes, so a close between them releases nothing twice.
 */
function detachAll(cells: readonly MemoCell<unknown>[]): void {
	for (const cell of cells) {
		const clean = cell.computation.color === "Clean";
		cell.computation.attached = false;
		cell.validatedAt = clean ? cell.realm.writes : -1;
	}
	for (const cell of cells) {
		for (const edge of cell.computation.edges) unsubscribe(edge);
	}
}

/**
 * The cycle (strongly connected set of attached memos) `cell` sits in, if
 * nothing outside it observes it and no owner pins a member: every
 * subscription to a member is an edge from another member. `undefined`
 * when `cell` is in no cycle, or the cycle is observed or pinned.
 *
 * Found by walking `cell`'s open edges to the memos upstream, then back
 * down the edges found, from `cell`: what both walks reach is its cycle.
 */
function unobservedCycle(
	cell: MemoCell<unknown>,
): readonly MemoCell<unknown>[] | undefined {
	const readers = new Map<MemoCell<unknown>, MemoCell<unknown>[]>();
	const upstream: MemoCell<unknown>[] = [cell];
	const found = new Set<MemoCell<unknown>>(upstream);
	for (let next = upstream.pop(); next !== undefined; next = upstream.pop()) {
		for (const { source, subscription } of next.computation.edges) {
			if (subscription === undefined || source.kind !== "memo") continue;
			const known = readers.get(source);
			if (known === undefined) readers.set(source, [next]);
			else known.push(next);
			if (found.has(source)) continue;
			found.add(source);
			upstream.push(source);
		}
	}
	const cycle: MemoCell<unknown>[] = [];
	const inCycle = new Set<MemoCell<unknown>>();
	const downstream = [...(readers.get(cell) ?? [])];
	for (
		let next = downstream.pop();
		next !== undefined;
		next = downstream.pop()
	) {
		if (inCycle.has(next)) continue;
		inCycle.add(next);
		cycle.push(next);
		downstream.push(...(readers.get(next) ?? []));
	}
	if (!inCycle.has(cell)) return undefined;
	for (const member of cycle) {
		if (member.pinned) return undefined;
		const fromCycle = (readers.get(member) ?? []).filter((reader) => {
			return inCycle.has(reader);
		});
		if (observers(member) !== fromCycle.length) return undefined;
	}
	return cycle;
}

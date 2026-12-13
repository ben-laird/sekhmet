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
 * cache, version, colour, flags and sources, with the version each source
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
 * Snapshots a computation's colour, attachment and sources, and returns
 * what restores them. The subscriptions a transaction closed are still
 * open (their closes wait for the commit), so restoring the field is
 * enough; the ones it opened close through their own undo entries.
 */
function snapshot(reader: Computation): () => void {
	const { colour, attached } = reader;
	const saved = reader.edges.map((edge) => {
		return { edge, version: edge.version, subscription: edge.subscription };
	});
	return () => {
		reader.colour = colour;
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
	if (first && source.kind === "memo") {
		journalMemo(source);
		attach(source.computation);
		// Read just now, so up to date until the next mark
		source.computation.colour = "Clean";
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
	if (source.kind !== "memo") return;
	if (source.marks.receiver.meta.audience().observers() > 0) return;
	const clean = source.computation.colour === "Clean";
	detach(source.computation);
	source.validatedAt = clean ? source.realm.writes : -1;
}

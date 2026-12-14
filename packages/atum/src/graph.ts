/**
 * Internal: push marks down, pull to validate. A write marks its readers
 * through nun (a signal's readers `Dirty`, a memo's `Check`); a marked
 * memo forwards one mark, then nothing until a read refreshes it. A
 * read pulls: a `Check` computation refreshes its sources in the order it
 * last read them, and recomputes only if one's version changed.
 *
 * @module
 */

import { None, Some } from "@sekhmet/enum/option";
import type { Cell, Computation, MemoCell, SignalCell } from "./cell.ts";
import { abandonRun, beginRun, endRun, journalMemo, track } from "./edges.ts";
import { circularMemo, writeInMemo } from "./issues.ts";
import { within } from "./realm.ts";
import { join, settleRealm } from "./transaction.ts";

/**
 * The one way a cell's value changes: ticks its version and the realm's
 * write clock, and sends one mark to its readers. Inside a transaction the
 * cell enlists first, with its value and version, and the flush waits for
 * the commit; outside one, the realm settles before the write returns. An
 * equal value changes nothing and marks no one.
 *
 * @template T The type of the value
 * @param options The cell, and its next value
 */
export function write<T>({
	cell,
	value,
}: {
	readonly cell: SignalCell<T>;
	readonly value: T;
}): void {
	const { realm } = cell;
	if (realm.frame.inMemo) writeInMemo();
	if (cell.equals(cell.value, value)) return;
	const tx = join(realm);
	tx?.enlist({ key: cell, participant: () => signalSnapshot(cell) });
	cell.value = value;
	cell.version++;
	realm.writes++;
	cell.marks.sender.send();
	if (tx === undefined) settleRealm(realm);
}

/** A signal's participant: puts back its value and version. */
function signalSnapshot<T>(cell: SignalCell<T>): {
	readonly rollback: () => void;
} {
	const { value, version } = cell;
	return {
		rollback: () => {
			cell.value = value;
			cell.version = version;
		},
	};
}

/**
 * Reads a cell's value, up to date, and registers the read with the
 * computation running now, if any, even when the read throws.
 *
 * @template T The type of the value
 * @param cell The cell
 * @returns Its value
 */
export function read<T>(cell: SignalCell<T> | MemoCell<T>): T {
	try {
		return peek(cell);
	} finally {
		// A read that threw is still a read: a caught throw keeps the source
		const { run } = cell.realm.frame;
		if (run !== undefined) track({ run, source: cell });
	}
}

/**
 * Reads a cell's value, up to date, without registering the read.
 *
 * @template T The type of the value
 * @param cell The cell
 * @returns Its value
 */
export function peek<T>(cell: SignalCell<T> | MemoCell<T>): T {
	if (cell.kind === "signal") return cell.value;
	return refresh(cell).value;
}

/**
 * Validates a computation by pulling: refreshes each source in the order it
 * was last read, and stops at the first whose version moved on.
 *
 * @param computation The computation
 * @returns Whether a source changed since the computation last read it
 */
export function sourcesChanged(computation: Computation): boolean {
	for (const edge of computation.edges) {
		try {
			refreshCell(edge.source);
		} catch {
			// A source that threw changed: the reader reruns and meets the throw itself
			return true;
		}
		if (edge.source.version !== edge.version) return true;
	}
	return false;
}

/**
 * Lets every memo upstream of `computation` that forwarded a mark forward
 * the next one again: its marked reader was dropped without pulling it.
 *
 * @param computation The dropped reader
 */
export function rearm(computation: Computation): void {
	for (const { source } of computation.edges) {
		if (source.kind !== "memo" || !source.forwarded) continue;
		source.forwarded = false;
		rearm(source.computation);
	}
}

/** Brings any cell up to date: a signal always is. */
function refreshCell(cell: Cell): void {
	if (cell.kind === "memo") refresh(cell);
}

/**
 * Brings a memo up to date and returns its cache. Attached, its color says
 * what to do; detached, it hears no marks, so it validates whenever a write
 * happened since it last did.
 */
function refresh<T>(cell: MemoCell<T>): { readonly value: T } {
	if (cell.computing) circularMemo();
	const { computation, realm } = cell;
	const { cache } = cell;
	if (cache !== undefined && !cell.forwarded) {
		if (computation.attached && computation.color === "Clean") return cache;
		if (!computation.attached && cell.validatedAt === realm.writes) {
			return cache;
		}
	}
	// What follows may change the memo, so a transaction must be able to put it back
	journalMemo(cell);
	// Its readers are pulling now, so its next mark must reach them
	cell.forwarded = false;
	if (cache === undefined) {
		const fresh = recompute(cell);
		if (!computation.attached) cell.validatedAt = realm.writes;
		return fresh;
	}
	if (computation.attached) {
		if (computation.color === "Clean") return cache;
		if (computation.color === "Check" && !sourcesChanged(computation)) {
			computation.color = "Clean";
			return cache;
		}
		return recompute(cell);
	}
	if (cell.validatedAt === realm.writes) return cache;
	const fresh = sourcesChanged(computation) ? recompute(cell) : cache;
	cell.validatedAt = realm.writes;
	return fresh;
}

/**
 * Runs a memo's compute, tracking what it reads. A value equal to the
 * cached one keeps the old version, so `Check` readers go back to `Clean`
 * without running. A compute that throws leaves the memo `Dirty` with no
 * cache, so the next read recomputes, and whatever value it then computes
 * ticks the version.
 */
function recompute<T>(cell: MemoCell<T>): { readonly value: T } {
	const { computation, realm } = cell;
	const run = beginRun(computation);
	const previous = cell.cache;
	cell.computing = true;
	let returned = false;
	let settled = false;
	try {
		const next = within({
			state: realm,
			frame: { run, owner: undefined, ownerWork: undefined, inMemo: true },
			run: () => {
				return cell.compute(
					previous === undefined ? None<T>() : Some(previous.value),
				);
			},
		});
		returned = true;
		const kept = previous !== undefined && cell.equals(previous.value, next);
		settled = true;
		if (kept) return previous;
		const fresh = { value: next };
		cell.cache = fresh;
		cell.version++;
		return fresh;
	} finally {
		cell.computing = false;
		if (returned) endRun(run);
		else abandonRun(run);
		computation.color = settled ? "Clean" : "Dirty";
		if (!settled) cell.cache = undefined;
	}
}

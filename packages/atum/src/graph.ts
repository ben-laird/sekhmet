/**
 * Internal: push marks down, pull to validate. A write marks its readers
 * through nun (a signal's readers `Dirty`, a memo's `Check`); a marked
 * memo forwards one mark, then nothing until a read refreshes it. A
 * read pulls: a `Check` computation refreshes its sources in the order it
 * last read them, and recomputes only if one's version changed.
 *
 * @module
 */

import { None, type Option, Some } from "@sekhmet/enum/option";
import { expectReady } from "@sekhmet/enum/poll/mini";
import {
	isOk,
	isPanicked,
	Ok,
	type Outcome,
	Panicked,
	unwrap,
	unwrapPanicked,
} from "@sekhmet/panic/outcome/mini";
import { poll } from "@sekhmet/vow/mini";
import type { Cell, Computation, MemoCell, SignalCell } from "./cell.ts";
import { abandonRun, beginRun, endRun, journalMemo, track } from "./edges.ts";
import { circularMemo, writeInMemo } from "./issues.ts";
import { type RealmState, within } from "./realm.ts";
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
 * Reads a cell's value, up to date, without registering the read. A memo
 * whose compute panicked rethrows that very panic, already reported.
 *
 * @template T The type of the value
 * @param cell The cell
 * @returns Its value
 */
export function peek<T>(cell: SignalCell<T> | MemoCell<T>): T {
	if (cell.kind === "signal") return cell.value;
	// A compute that reads a memo still validating below it closes a cycle
	if (cell.validating) circularMemo();
	return unwrap(refresh(cell));
}

/**
 * Brings a memo up to date without reading its outcome, so a cached panic
 * isn't rethrown: an eager memo's refresh at a flush.
 *
 * @param cell The memo
 */
export function refreshMemo(cell: MemoCell<unknown>): void {
	refresh(cell);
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
			// A throw past a memo's boundary (a hook that threw): the reader meets it itself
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
 * Brings a memo up to date and returns its cached outcome. Attached, its
 * color says what to do; detached, it hears no marks, so it validates
 * whenever a write happened since it last did.
 *
 * In a cycle, validation reaches the memo again: that inner refresh
 * returns the cache, and the outer one decides. Once it settles, each edge
 * read from it while it was on the stack takes its final version.
 */
function refresh<T>(cell: MemoCell<T>): Outcome<T> {
	if (cell.computing) circularMemo();
	const { computation, realm } = cell;
	const { cache } = cell;
	if (cache !== undefined) {
		if (cell.validating) return cache;
		if (!cell.forwarded) {
			if (computation.attached && computation.color === "Clean") return cache;
			if (!computation.attached && cell.validatedAt === realm.writes) {
				return cache;
			}
		}
	}
	try {
		return revalidate(cell);
	} finally {
		if (cell.cycle.length > 0) closeCycle(cell);
	}
}

/**
 * Gives each edge read from a memo while it was computing or validating (a
 * cycle) the memo's settled version, so the cycle's panic is computed once
 * per change: read mid-refresh, the edge saw a version about to move on.
 */
function closeCycle(cell: MemoCell<unknown>): void {
	for (const edge of cell.cycle.splice(0)) edge.version = cell.version;
}

/** Whether a memo's sources changed, with the memo marked as validating. */
function validate(cell: MemoCell<unknown>): boolean {
	cell.validating = true;
	try {
		return sourcesChanged(cell.computation);
	} finally {
		cell.validating = false;
	}
}

/** The slow half of {@linkcode refresh}: the memo may change. */
function revalidate<T>(cell: MemoCell<T>): Outcome<T> {
	const { computation, realm } = cell;
	const { cache } = cell;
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
		if (computation.color === "Check" && !validate(cell)) {
			computation.color = "Clean";
			return cache;
		}
		return recompute(cell);
	}
	if (cell.validatedAt === realm.writes) return cache;
	const fresh = validate(cell) ? recompute(cell) : cache;
	cell.validatedAt = realm.writes;
	return fresh;
}

/**
 * Runs a memo's compute, tracking what it reads, and caches what it
 * settles: `Ok` of its value, or `Panicked` of what it (or its `equals`)
 * threw, reported once by the realm's boundary. A value equal to the cached
 * one, or the very panic already cached, keeps the old version, so `Check`
 * readers go back to `Clean` without running; anything else ticks it, a
 * value after a panic included. A throw past the boundary (a hook that
 * threw) leaves the memo `Dirty` with no cache, so the next read recomputes.
 */
function recompute<T>(cell: MemoCell<T>): Outcome<T> {
	const { computation, realm } = cell;
	const run = beginRun(computation);
	const previous = cell.cache;
	cell.computing = true;
	let settled: Outcome<T> | undefined;
	try {
		settled = attempt({
			state: realm,
			work: () => {
				const next = within({
					state: realm,
					frame: { run, owner: undefined, ownerWork: undefined, inMemo: true },
					run: () => cell.compute(previousValue(previous)),
				});
				const kept =
					previous !== undefined &&
					isOk(previous) &&
					cell.equals(unwrap(previous), next);
				return kept ? previous : Ok(next);
			},
		});
	} finally {
		cell.computing = false;
		// A cached panic stands on what the compute read before it threw, as a value does
		if (settled === undefined) abandonRun(run);
		else endRun(run);
		computation.color = settled === undefined ? "Dirty" : "Clean";
		if (settled === undefined) cell.cache = undefined;
	}
	if (previous !== undefined && unchanged({ previous, next: settled })) {
		return previous;
	}
	cell.cache = settled;
	cell.version++;
	return settled;
}

/** What a compute is handed: the last value, or `None` first and after a panic. */
function previousValue<T>(previous: Outcome<T> | undefined): Option<T> {
	if (previous === undefined || !isOk(previous)) return None<T>();
	return Some(unwrap(previous));
}

/**
 * Whether a recompute kept the cache: the very outcome (an equal value
 * keeps it), or a panic with the very payload already cached.
 */
function unchanged({
	previous,
	next,
}: {
	readonly previous: Outcome<unknown>;
	readonly next: Outcome<unknown>;
}): boolean {
	if (previous === next) return true;
	if (!isPanicked(previous) || !isPanicked(next)) return false;
	return unwrapPanicked(previous) === unwrapPanicked(next);
}

/**
 * Runs `work`, settling a throw as `Panicked` through the realm's
 * boundary, which reports it once, by identity (a panic a source's memo
 * already reported isn't reported again), and wraps a foreign throw in a
 * `Panic`. The boundary is entered only on a throw, so a compute that
 * returns pays for no `Vow`.
 */
function attempt<T>({
	state,
	work,
}: {
	readonly state: RealmState;
	readonly work: () => Outcome<T>;
}): Outcome<T> {
	try {
		return work();
	} catch (thrown: unknown) {
		const caught = state.panics.catchUnwind((): never => {
			throw thrown;
		});
		const payload = unwrapPanicked(
			expectReady(poll(caught), "a rethrow settles at once"),
		);
		return Panicked(payload);
	}
}

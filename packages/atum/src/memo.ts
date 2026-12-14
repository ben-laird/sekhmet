/**
 * `memo`: a lazy derived value, computed from what it reads, recomputed
 * only when one of those reads changed and someone reads it.
 *
 * @module
 */

import type { Option } from "@sekhmet/enum/option";
import { channel } from "@sekhmet/nun";
import type { MemoCell } from "./cell.ts";
import { journalMemo } from "./edges.ts";
import { peek, read } from "./graph.ts";
import { type Realm, type RealmState, stateOf } from "./realm.ts";
import { type Equals, metaOf, type SignalReader } from "./signal.ts";

// Read once at load, so a later patch can't skip the freeze (access tiers, rule 7)
const { freeze } = Object;

/** What a memo is made of. */
export interface MemoOptions<T> {
	/** The realm it belongs to. */
	readonly realm: Realm;
	/**
	 * Computes the value from what it reads, given the previous value
	 * (`None` the first time, and after a panic). It must not write a
	 * signal; a throw is cached as a panic.
	 */
	readonly compute: (previous: Option<T>) => T;
	/** When a recompute changes nothing; `Object.is` by default. */
	readonly equals?: Equals<T>;
	/**
	 * What its nun node is called in the event graph, its
	 * `meta.node().label`, for devtools and tests; none by default.
	 */
	readonly label?: string | undefined;
}

/**
 * Makes a lazy memo: a derived value that computes nothing until it is
 * read, and caches what it computed.
 *
 * - **Pull.** A read refreshes it: it asks the sources it last read, in
 *   order, whether they changed, and recomputes only if one did.
 * - **Cut-off.** A recompute to an equal value keeps the old version, so
 *   what reads the memo doesn't run.
 * - **Lazy both ways.** While something tracks it, it subscribes to its
 *   sources and hears their marks; when the last reader lets go, it
 *   unsubscribes but keeps its cache and the versions it saw, so the next
 *   read only revalidates.
 * - **A panic is cached too.** A compute (or `equals`) that throws is
 *   caught by the realm's boundary and reported once; the memo keeps the
 *   `Panic` as it keeps a value, so every read, `peek` included, rethrows
 *   that very panic without recomputing, until a source changes. A foreign
 *   throw is the panic's `cause`.
 *
 * @template T The type of the value
 * @param options The realm, the compute, the equality, and an optional
 *   label for its node in the event graph
 * @returns The memo's reader, read like a signal's, and frozen as one is
 * @throws {Panic} on a read, the panic its compute settled, cached and
 *   reported once: `atum/CircularMemo` if its compute reads it, or a
 *   memo in a cycle with it,
 *   `atum/WriteInMemo` if its compute writes a signal, or a panic holding
 *   what its compute threw
 *
 * @example
 * ```ts
 * import { memo, realm, signal } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const width = signal({ realm: world, initial: 3 });
 * const area = memo({ realm: world, compute: () => width.reader.get() ** 2 });
 *
 * assertEquals(area.get(), 9);
 * width.writer.set(4);
 * assertEquals(area.get(), 16);
 * ```
 */
export function memo<T>({
	realm,
	compute,
	equals = Object.is,
	label,
}: MemoOptions<T>): SignalReader<T> {
	const cell = memoCell({ state: stateOf(realm), compute, equals, label });
	return freeze({
		get: () => read(cell),
		peek: () => peek(cell),
		meta: metaOf(cell),
	});
}

/**
 * Internal: builds a memo's cell, the plain record {@linkcode memo} and
 * `eagerMemo` read through. Tests use it to see the cell's edges.
 *
 * @template T The type of the value
 * @param options The realm's state, the compute, the equality, its node's
 *   label, and what else hears each mark (an eager memo queues itself)
 * @returns The cell
 */
export function memoCell<T>({
	state,
	compute,
	equals,
	label,
	heard,
}: {
	readonly state: RealmState;
	readonly compute: (previous: Option<T>) => T;
	readonly equals: Equals<T>;
	readonly label?: string | undefined;
	readonly heard?: () => void;
}): MemoCell<T> {
	const marks = channel<void>({ panics: state.panics, label });
	const cell: MemoCell<T> = {
		kind: "memo",
		realm: state,
		cache: undefined,
		version: 0,
		computation: {
			color: "Dirty",
			attached: false,
			edges: [],
			bySource: new Map(),
			// Forwards one mark until a read refreshes it; a later mark only strengthens
			mark: (mark) => {
				// A transaction must be able to put back the color and flag this changes
				journalMemo(cell);
				const { computation } = cell;
				if (mark === "Dirty" || computation.color === "Clean") {
					computation.color = mark;
				}
				heard?.();
				if (cell.forwarded) return;
				cell.forwarded = true;
				marks.sender.send();
			},
		},
		validatedAt: -1,
		computing: false,
		validating: false,
		cycle: [],
		pinned: false,
		forwarded: false,
		marks,
		compute,
		equals,
	};
	return cell;
}

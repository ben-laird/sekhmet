/**
 * `effect`: a side effect that re-runs, once per change, whenever
 * something it read changed.
 *
 * @module
 */

import { DispatchController, type DispatchSignal } from "@sekhmet/dispatch";
import { expectReady } from "@sekhmet/enum/poll/mini";
import { Ok } from "@sekhmet/enum/result";
import type { Lifetime } from "@sekhmet/lifetime";
import * as outcome from "@sekhmet/panic/outcome/mini";
import { transact } from "@sekhmet/seshat";
import { poll } from "@sekhmet/vow/mini";
import type { Colour, Computation } from "./cell.ts";
import { abandonRun, beginRun, detach, endRun } from "./edges.ts";
import { Disposed, type EffectEnd, Panicked } from "./effect-end/main/mod.ts";
import { enqueue, type QueuedWork } from "./flush.ts";
import { rearm, sourcesChanged } from "./graph.ts";
import { unowned } from "./issues.ts";
import { type Realm, stateOf, within } from "./realm.ts";
import { joinGraph, restoring } from "./transaction.ts";

/** What an effect's body is handed on each run. */
export interface EffectRun {
	/**
	 * Registers a cleanup for this run: it runs before the next run, or
	 * when the effect ends, whichever comes first.
	 *
	 * @param cleanup What to undo
	 */
	onCleanup(cleanup: () => void): void;
}

/** What an effect is made of. */
export interface EffectOptions {
	/** The realm it belongs to. */
	readonly realm: Realm;
	/**
	 * The body: runs at once, then again whenever something it read
	 * changed. It is synchronous; a promise it returns is not awaited.
	 */
	readonly run: (run: EffectRun) => void;
}

/** A running effect: its lifetime, and how it ended. */
export interface Effect {
	/**
	 * Its lifetime, a child of its owner's: end it to dispose the effect.
	 *
	 * @returns The lifetime
	 */
	lifetime(): Lifetime;
	/**
	 * Dispatches once, as the effect starts ending: `Disposed()` when its
	 * lifetime ended, `Panicked(payload)` when its body panicked.
	 */
	readonly ended: DispatchSignal<EffectEnd>;
}

/**
 * Makes an effect, owned by the owner now (a `root`'s run, or another
 * effect's run), and runs it at once.
 *
 * - **Once per change.** However many of its sources a write reaches, the
 *   effect is queued once, and runs once the write returns (or, inside a
 *   transaction such as a `batch`, once the outermost commits), after every
 *   memo it reads is consistent: it never sees half of a change. The
 *   exception is an effect made in another's run: queued in the same pass
 *   as its parent, it may run once before the parent's re-run disposes it.
 * - **Its first run is a transaction.** Writes it makes flush when
 *   `effect` returns. Made inside an open transaction, it runs at once,
 *   seeing that transaction's tentative values, and a rollback disposes it.
 * - **Panics are isolated.** A body that panics ends the effect
 *   `Panicked`, reported once by the realm's boundary; its siblings run.
 * - **Owned.** Each run gets a child lifetime that the next run ends
 *   first, running its `onCleanup`s and disposing the effects made in it.
 *
 * @param options The realm, and the body
 * @returns The effect
 * @throws {Panic} `atum/Unowned` with no owner, as inside a memo's compute
 *
 * @example
 * ```ts
 * import { effect, realm, root, signal } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const name = signal({ realm: world, initial: "Ada" });
 * const greetings: string[] = [];
 *
 * root({
 * 	realm: world,
 * 	run: () => {
 * 		effect({ realm: world, run: () => void greetings.push(`Hi, ${name.reader.get()}`) });
 * 	},
 * });
 * name.writer.set("Grace");
 * assertEquals(greetings, ["Hi, Ada", "Hi, Grace"]);
 * ```
 */
export function effect({ realm, run }: EffectOptions): Effect {
	const state = stateOf(realm);
	const owner = state.frame.owner;
	if (owner === undefined) unowned();
	const lifetime: Lifetime = owner.child({ value: undefined });
	const ended = new DispatchController<EffectEnd>({ panics: state.panics });
	let alive = true;
	let queued = false;
	let current: Lifetime | undefined;

	const computation: Computation = {
		colour: "Dirty",
		attached: true,
		edges: [],
		bySource: new Map(),
		// Queued once until it runs; a later mark only strengthens
		mark: (mark) => {
			if (!alive) return;
			joinGraph(state)?.enlist({ key: computation, participant: marked });
			if (mark === "Dirty" || computation.colour === "Clean") {
				computation.colour = mark;
			}
			if (queued) return;
			queued = true;
			enqueue({ flush: state.flush, work });
		},
	};

	// Its participant in a transaction that marks it: puts back its colour and queued flag
	const marked = (): { readonly rollback: () => void } => {
		const colour: Colour = computation.colour;
		const wasQueued = queued;
		return {
			rollback: () => {
				computation.colour = colour;
				queued = wasQueued;
			},
		};
	};

	// Inside a transaction its edges close once the outermost settles: those closes can't be undone
	const finish = (end: EffectEnd): void => {
		if (!alive) return;
		alive = false;
		if (joinGraph(state) === undefined) detach(computation);
		else state.journal.ended.push(() => detach(computation));
		ended.dispatch(end);
	};

	// Validates, then runs the body with a fresh run lifetime
	const body = (): void => {
		if (!alive || computation.colour === "Clean") return;
		if (computation.colour === "Check" && !sourcesChanged(computation)) {
			computation.colour = "Clean";
			return;
		}
		current?.end();
		computation.colour = "Clean";
		const owned: Lifetime = lifetime.child({ value: undefined });
		current = owned;
		const tracking = beginRun(computation);
		let returned = false;
		try {
			within({
				state,
				frame: { run: tracking, owner: owned, inMemo: false },
				run: () => {
					run({ onCleanup: (cleanup) => void owned.defer(() => cleanup()) });
				},
			});
			returned = true;
		} finally {
			if (returned) endRun(tracking);
			else abandonRun(tracking);
		}
	};

	const step = (): void => {
		queued = false;
		const caught = expectReady(
			poll(state.panics.catchUnwind(body)),
			"a synchronous effect run settles at once",
		);
		if (outcome.isPanicked(caught)) {
			finish(Panicked(outcome.unwrapPanicked(caught)));
			lifetime.end();
		}
	};

	const work: QueuedWork = {
		run: step,
		// Keeps its colour, and rearms the memos that marked it, so the next change re-queues it
		drop: () => {
			queued = false;
			rearm(computation);
		},
	};

	lifetime.ending.whenDispatched(() => void finish(Disposed()));
	// Made inside a transaction that rolls back, it was never made
	joinGraph(state)?.onRollback(() => {
		restoring({ state, run: () => void lifetime.end() });
	});
	// The first run is its own transaction: its writes flush when it returns
	transact({
		context: state.transactions,
		run: () => {
			step();
			return Ok(undefined);
		},
	});
	return { lifetime: () => lifetime, ended: ended.signal };
}

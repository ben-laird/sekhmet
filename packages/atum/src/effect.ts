/**
 * `effect`: a side effect that re-runs, once per change, whenever
 * something it read changed.
 *
 * @module
 */

import { DispatchController, type DispatchSignal } from "@sekhmet/dispatch";
import { expectReady } from "@sekhmet/enum/poll/mini";
import type { Lifetime } from "@sekhmet/lifetime";
import * as outcome from "@sekhmet/panic/outcome/mini";
import { poll } from "@sekhmet/vow/mini";
import type { Color, Computation } from "./cell.ts";
import { abandonRun, beginRun, detach, endRun } from "./edges.ts";
import { Disposed, type EffectEnd, Panicked } from "./effect-end/main/mod.ts";
import { enqueue, type OwnerWork, ownerQueue } from "./flush.ts";
import { rearm, sourcesChanged } from "./graph.ts";
import { asyncEffect, unowned } from "./issues.ts";
import { type Realm, stateOf, within } from "./realm.ts";
import { refuseThenable } from "./thenable.ts";
import { hold, joinGraph, whenSettled } from "./transaction.ts";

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
	 * changed. It is synchronous: a body that returns a thenable (an
	 * `async` body) panics with `atum/AsyncEffect`, ending the effect.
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
 *   memo it reads is consistent: it never sees half of a change.
 * - **Owners first.** An effect made in another's run never runs while that
 *   owner is queued, whether queued in the same pass or marked by an effect
 *   earlier in that pass: the owner runs first, and its re-run disposes the
 *   child it replaces.
 * - **Its first run holds the flush.** Writes it makes flush once, when
 *   `effect` returns. Made inside an open transaction, it runs at once as
 *   part of it, seeing its tentative values, and a rollback disposes it.
 * - **Panics are isolated.** A body that panics ends the effect
 *   `Panicked`, reported once by the realm's boundary; its siblings run.
 *   A body that returns a thenable panics too, with `atum/AsyncEffect`:
 *   reads after an `await` would go untracked, and throws be lost.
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
	const { owner, ownerWork } = state.frame;
	if (owner === undefined) unowned();
	const lifetime: Lifetime = owner.child({ value: undefined });
	const ended = new DispatchController<EffectEnd>({ panics: state.panics });
	let alive = true;
	const queue = ownerQueue(state.flush);
	// Cleared once it ends, so a handle kept after its owner holds no owner alive
	let ownedBy: OwnerWork | undefined = ownerWork;
	let disown: (() => void) | undefined = ownerWork?.adopt();
	let current: Lifetime | undefined;

	const computation: Computation = {
		color: "Dirty",
		attached: true,
		edges: [],
		bySource: new Map(),
		// Queued once until it runs; a later mark only strengthens
		mark: (mark) => {
			if (!alive) return;
			joinGraph(state)?.enlist({ key: computation, participant: marked });
			if (mark === "Dirty" || computation.color === "Clean") {
				computation.color = mark;
			}
			if (queue.isQueued()) return;
			queue.setQueued(true);
			enqueue({ flush: state.flush, work });
		},
	};

	// Its participant in a transaction that marks it: puts back its color and queued flag
	const marked = (): { readonly rollback: () => void } => {
		const color: Color = computation.color;
		const wasQueued = queue.isQueued();
		return {
			rollback: () => {
				computation.color = color;
				queue.setQueued(wasQueued);
			},
		};
	};

	// Inside a transaction its edges close once the outermost settles: those closes can't be undone
	const finish = (end: EffectEnd): void => {
		if (!alive) return;
		alive = false;
		ownedBy = undefined;
		disown?.();
		disown = undefined;
		whenSettled({ state, run: () => detach(computation) });
		ended.dispatch(end);
	};

	// Validates, then runs the body with a fresh run lifetime
	const body = (): void => {
		if (!alive || computation.color === "Clean") return;
		if (computation.color === "Check" && !sourcesChanged(computation)) {
			computation.color = "Clean";
			return;
		}
		current?.end();
		computation.color = "Clean";
		const owned: Lifetime = lifetime.child({ value: undefined });
		current = owned;
		const tracking = beginRun(computation);
		let returned = false;
		try {
			within({
				state,
				frame: {
					run: tracking,
					owner: owned,
					ownerWork: work,
					inMemo: false,
				},
				run: () => {
					const value: unknown = run({
						onCleanup: (cleanup) => void owned.defer(() => cleanup()),
					});
					// Inside the try: its reads count as a throwing body's would
					refuseThenable({ value, refuse: asyncEffect });
				},
			});
			returned = true;
		} finally {
			if (returned) endRun(tracking);
			else abandonRun(tracking);
		}
	};

	const step = (): void => {
		queue.setQueued(false);
		const caught = expectReady(
			poll(state.panics.catchUnwind(body)),
			"a synchronous effect run settles at once",
		);
		if (outcome.isPanicked(caught)) {
			finish(Panicked(outcome.unwrapPanicked(caught)));
			lifetime.end();
		}
	};

	const work: OwnerWork = {
		run: step,
		// Keeps its color, and rearms the memos that marked it, so the next change re-queues it
		drop: () => {
			queue.setQueued(false);
			rearm(computation);
		},
		get owner(): OwnerWork | undefined {
			return ownedBy;
		},
		isQueued: queue.isQueued,
		adopt: queue.adopt,
	};

	lifetime.ending.whenDispatched(() => void finish(Disposed()));
	// Made inside a transaction that rolls back, it was never made
	joinGraph(state)?.onRollback(() => void lifetime.end());
	// The first run's writes flush when it returns, or join the open transaction
	hold({ state, run: step });
	return { lifetime: () => lifetime, ended: ended.signal };
}

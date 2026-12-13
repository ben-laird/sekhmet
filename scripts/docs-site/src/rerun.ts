/**
 * Re-running a job after changes, debounced: a burst of changes (a branch
 * switch, a merge) settles into one run, and changes during a run queue at
 * most one more, which settles again once the run finishes. `stepRerun` is
 * the pure rule; `rerunner` drives it with a scheduler passed in.
 *
 * @module
 */

/** Where a rerunner is: idle, waiting for changes to settle, or running. */
export type RerunState =
	| { readonly kind: "Idle" }
	| { readonly kind: "Settling"; readonly triggers: readonly string[] }
	| {
			readonly kind: "Running";
			/** The changes seen during the run, to run for once it finishes; empty when none. */
			readonly queued: readonly string[];
	  };
// {}

/** What happens to a rerunner. */
export type RerunEvent =
	| { readonly kind: "Changed"; readonly path: string }
	| { readonly kind: "Settled" }
	| { readonly kind: "Finished" };
// {}

/** What a step asks its driver to do. */
export type RerunEffect =
	| { readonly kind: "None" }
	/** (Re)start the settling timer, dropping any running one. */
	| { readonly kind: "Arm" }
	| { readonly kind: "Run"; readonly triggers: readonly string[] };
// {}

/** A rerunner with nothing to do. */
export const IDLE: RerunState = { kind: "Idle" };

const NONE: RerunEffect = { kind: "None" };

/** Adds `path` to `paths` unless it is already there, keeping the order paths came in. */
function including({
	paths,
	path,
}: {
	readonly paths: readonly string[];
	readonly path: string;
}): readonly string[] {
	return paths.includes(path) ? paths : [...paths, path];
}

/**
 * The rerun rule: one step from `state` on `event`.
 *
 * - A change while idle or settling (re)arms the timer, so a burst settles once.
 * - Settling runs for every change seen since the last run.
 * - A change while running is queued; when the run finishes, a non-empty
 *   queue settles again, so at most one more run follows.
 * - A `Settled` or `Finished` that doesn't fit the state changes nothing.
 *
 * @param params.state - Where the rerunner is
 * @param params.event - What happened
 * @returns The next state, and what the driver should do
 */
export function stepRerun({
	state,
	event,
}: {
	readonly state: RerunState;
	readonly event: RerunEvent;
}): { readonly state: RerunState; readonly effect: RerunEffect } {
	switch (event.kind) {
		case "Changed": {
			if (state.kind === "Running") {
				const queued = including({ paths: state.queued, path: event.path });
				return { state: { kind: "Running", queued }, effect: NONE };
			}
			const triggers = state.kind === "Settling" ? state.triggers : [];
			return {
				state: {
					kind: "Settling",
					triggers: including({ paths: triggers, path: event.path }),
				},
				effect: { kind: "Arm" },
			};
		}
		case "Settled": {
			if (state.kind !== "Settling") return { state, effect: NONE };
			return {
				state: { kind: "Running", queued: [] },
				effect: { kind: "Run", triggers: state.triggers },
			};
		}
		case "Finished": {
			if (state.kind !== "Running") return { state, effect: NONE };
			if (state.queued.length === 0) return { state: IDLE, effect: NONE };
			return {
				state: { kind: "Settling", triggers: state.queued },
				effect: { kind: "Arm" },
			};
		}
	}
}

/** Runs a task after a delay; the returned function cancels it if it hasn't run. */
export interface Scheduler {
	/** Schedules `task` to run once, `delay` milliseconds from now. */
	schedule(params: {
		readonly delay: number;
		readonly task: () => void;
	}): () => void;
}

/** A running rerunner. */
export interface Rerunner {
	/** Reports a change at `path`. */
	changed(path: string): void;
	/** Stops it: cancels a pending run, ignores further changes, and resolves once a run in flight finishes. */
	close(): Promise<void>;
}

/**
 * Drives {@linkcode stepRerun}: reports changes, arms the scheduler, and runs
 * the job.
 *
 * @param params.delay - How long changes must stop for before a run, in milliseconds
 * @param params.scheduler - The timer, passed in so tests control time
 * @param params.run - The job, given the changes that triggered it; it must
 *   not reject, so it reports its own failures
 * @returns The rerunner
 */
export function rerunner({
	delay,
	scheduler,
	run,
}: {
	readonly delay: number;
	readonly scheduler: Scheduler;
	readonly run: (triggers: readonly string[]) => Promise<void>;
}): Rerunner {
	let state = IDLE;
	let cancel: (() => void) | undefined;
	let inFlight: Promise<void> = Promise.resolve();
	let closed = false;

	const dispatch = (event: RerunEvent): void => {
		if (closed) return;
		const next = stepRerun({ state, event });
		state = next.state;
		const effect = next.effect;
		if (effect.kind === "Arm") {
			cancel?.();
			cancel = scheduler.schedule({
				delay,
				task: () => {
					cancel = undefined;
					dispatch({ kind: "Settled" });
				},
			});
		} else if (effect.kind === "Run") {
			inFlight = run(effect.triggers).finally(() => {
				dispatch({ kind: "Finished" });
			});
		}
	};

	return {
		changed: (path) => {
			dispatch({ kind: "Changed", path });
		},
		close: () => {
			closed = true;
			cancel?.();
			cancel = undefined;
			return inFlight;
		},
	};
}

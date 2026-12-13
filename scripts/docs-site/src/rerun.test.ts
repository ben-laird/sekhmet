/**
 * The rerun rule and its driver: a burst of changes settles into one run, and
 * changes during a run queue at most one more.
 */

import { assertEquals } from "@std/assert";
import {
	IDLE,
	type RerunEvent,
	type RerunState,
	rerunner,
	type Scheduler,
	stepRerun,
} from "./rerun.ts";

/** A changed source. */
const README = "README.md";

/** Another changed source. */
const GUIDE = "packages/nun/docs/guide.md";

/** A third changed source. */
const GLOSSARY = "docs/glossary.md";

/** The settling delay the driver tests use. */
const DELAY = 300;

/** Steps the rule through `events` from `state`, collecting each effect. */
function stepAll({
	state,
	events,
}: {
	readonly state: RerunState;
	readonly events: readonly RerunEvent[];
}): { state: RerunState; effects: string[] } {
	let current = state;
	const effects: string[] = [];
	for (const event of events) {
		const next = stepRerun({ state: current, event });
		current = next.state;
		effects.push(next.effect.kind);
	}
	return { state: current, effects };
}

Deno.test("a change while idle arms the timer", () => {
	// Given: an idle rerunner
	const state = IDLE;

	// When: a source changes
	const next = stepRerun({ state, event: { kind: "Changed", path: README } });

	// Then: it settles on that change and arms the timer

	assertEquals(
		next,
		{
			state: { kind: "Settling", triggers: [README] },
			effect: { kind: "Arm" },
		},
		"a first change should start settling and arm the timer",
	);
});

Deno.test("a burst of changes settles into one run for every change", () => {
	// Given: an idle rerunner and a burst with a repeated path
	const events: RerunEvent[] = [
		{ kind: "Changed", path: README },
		{ kind: "Changed", path: GUIDE },
		{ kind: "Changed", path: README },
		{ kind: "Settled" },
	];

	// When: the burst arrives, then the timer fires
	const { state, effects } = stepAll({ state: IDLE, events });

	// Then: each change re-arms, and one run covers both paths, once each

	assertEquals(
		effects,
		["Arm", "Arm", "Arm", "Run"],
		"each change should re-arm the timer, and settling should run once",
	);

	assertEquals(
		state,
		{ kind: "Running", queued: [] },
		"the rerunner should be running with nothing queued",
	);
});

Deno.test("settling runs for the changes in the order they came", () => {
	// Given: a rerunner settling on two changes
	const state: RerunState = { kind: "Settling", triggers: [GUIDE, README] };

	// When: the timer fires
	const next = stepRerun({ state, event: { kind: "Settled" } });

	// Then: it runs for both, in order

	assertEquals(
		next.effect,
		{ kind: "Run", triggers: [GUIDE, README] },
		"the run should name every change since the last run, in order",
	);
});

Deno.test("changes during a run queue exactly one more run", () => {
	// Given: a running rerunner
	const running: RerunState = { kind: "Running", queued: [] };

	// When: two changes arrive, the run finishes, and the timer fires
	const { state, effects } = stepAll({
		state: running,
		events: [
			{ kind: "Changed", path: GUIDE },
			{ kind: "Changed", path: GLOSSARY },
			{ kind: "Finished" },
			{ kind: "Settled" },
		],
	});

	// Then: the changes start nothing mid-run, then settle into one more run

	assertEquals(
		effects,
		["None", "None", "Arm", "Run"],
		"changes mid-run should wait, then settle into one run",
	);

	assertEquals(
		state,
		{ kind: "Running", queued: [] },
		"the queued run should be running with nothing queued",
	);
});

Deno.test("a run that finishes with nothing queued goes idle", () => {
	// Given: a running rerunner with nothing queued
	const state: RerunState = { kind: "Running", queued: [] };

	// When: the run finishes
	const next = stepRerun({ state, event: { kind: "Finished" } });

	// Then: it is idle and asks for nothing

	assertEquals(
		next,
		{ state: IDLE, effect: { kind: "None" } },
		"a run with nothing queued should leave the rerunner idle",
	);
});

Deno.test("a stray Settled or Finished changes nothing", () => {
	// Given: an idle rerunner
	const state = IDLE;

	// When: a timer or run event arrives that doesn't fit
	const { state: after, effects } = stepAll({
		state,
		events: [{ kind: "Settled" }, { kind: "Finished" }],
	});

	// Then: it stays idle and asks for nothing

	assertEquals(after, IDLE, "a stray event should leave the state alone");

	assertEquals(
		effects,
		["None", "None"],
		"a stray event should ask for nothing",
	);
});

/** A scheduler whose time moves only when the test fires its pending task. */
function manualScheduler(): Scheduler & {
	readonly pending: () => number;
	readonly fire: () => void;
} {
	const tasks = new Set<() => void>();
	return {
		schedule: ({ task }) => {
			tasks.add(task);
			return () => {
				tasks.delete(task);
			};
		},
		pending: () => {
			return tasks.size;
		},
		fire: () => {
			const due = [...tasks];
			tasks.clear();
			for (const task of due) task();
		},
	};
}

/** A job that records each run's triggers and finishes only when the test says so. */
function controlledJob(): {
	readonly runs: (readonly string[])[];
	readonly run: (triggers: readonly string[]) => Promise<void>;
	readonly finish: () => Promise<void>;
} {
	const runs: (readonly string[])[] = [];
	let resolve: (() => void) | undefined;
	return {
		runs,
		run: (triggers) => {
			runs.push(triggers);
			const deferred = Promise.withResolvers<void>();
			resolve = deferred.resolve;
			return deferred.promise;
		},
		finish: async () => {
			resolve?.();
			resolve = undefined;
			// Lets the run's `finally` report the finish.
			await Promise.resolve();
			await Promise.resolve();
		},
	};
}

Deno.test("rerunner runs once per settled burst and queues one run behind it", async () => {
	// Given: a rerunner on a manual scheduler
	const scheduler = manualScheduler();
	const job = controlledJob();
	const rerun = rerunner({ delay: DELAY, scheduler, run: job.run });

	// When: a burst arrives and settles
	rerun.changed(README);
	rerun.changed(GUIDE);

	// Then: one timer is pending, and firing it runs once for the burst

	assertEquals(scheduler.pending(), 1, "a burst should hold one timer");

	scheduler.fire();

	assertEquals(job.runs, [[README, GUIDE]], "the burst should run once");

	// When: changes arrive mid-run, then the run finishes and settles
	rerun.changed(GLOSSARY);
	rerun.changed(README);

	// Then: nothing starts mid-run; after the finish one more run covers them

	assertEquals(scheduler.pending(), 0, "no timer should start mid-run");

	await job.finish();
	scheduler.fire();

	assertEquals(
		job.runs,
		[
			[README, GUIDE],
			[GLOSSARY, README],
		],
		"the changes seen mid-run should run once after it",
	);

	await job.finish();
	await rerun.close();
});

Deno.test("closing a rerunner cancels its timer and ignores later changes", async () => {
	// Given: a rerunner with a pending timer
	const scheduler = manualScheduler();
	const job = controlledJob();
	const rerun = rerunner({ delay: DELAY, scheduler, run: job.run });
	rerun.changed(README);

	// When: it closes, and another change arrives
	await rerun.close();
	rerun.changed(GUIDE);

	// Then: no timer is left and nothing ran

	assertEquals(scheduler.pending(), 0, "closing should cancel the timer");

	assertEquals(job.runs, [], "a closed rerunner should run nothing");
});

Deno.test("closing a rerunner waits for its run in flight", async () => {
	// Given: a rerunner whose run is in flight
	const scheduler = manualScheduler();
	const job = controlledJob();
	const rerun = rerunner({ delay: DELAY, scheduler, run: job.run });
	rerun.changed(README);
	scheduler.fire();
	let closed = false;

	// When: it closes while the run is in flight
	const closing = rerun.close().then(() => {
		closed = true;
	});
	await Promise.resolve();

	// Then: close resolves only once the run finishes

	assertEquals(closed, false, "close should wait for the run in flight");

	await job.finish();
	await closing;

	assertEquals(closed, true, "close should resolve once the run finishes");
});

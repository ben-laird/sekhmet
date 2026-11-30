/**
 * How a shared scheduler and its fibers fail: a raw task that throws leaves
 * the scheduler stuck in `Running`, so later fibers never run; a
 * `stepBudget` of 0 or NaN, on a fiber or a scheduler, never makes
 * progress; and a long left-nested chain of `map`s costs a call per level
 * on every step. Each runs on a hand-cranked schedule with a bounded number
 * of turns, so a stall shows up as a failed assertion rather than a hang.
 * Today's behavior is pinned where that's safe, and the expected behavior
 * is written down in ignored tests that link their issues. Exercises
 * `@sekhmet/effect`'s effect, fiber, runtime, scheduler and scheduler state.
 */

import { type Effect, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import type { FiberResult } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";

/** Turns a test cranks before it calls the scheduler stalled. */
const MAX_TURNS = 100;

/** The budgets the schedulers document as invalid: not a positive integer. */
const INVALID_BUDGETS: readonly number[] = [0, Number.NaN];

/** What the fiber forked after a failure succeeds with. */
const VALUE = 42;

/** The message the raw task throws with. */
const TASK_FAILURE = "task failed";

/**
 * A scheduler whose schedule function only queues each turn, so the test
 * cranks them one at a time; `pendingTurns` counts the turns not yet run.
 */
function handCrankedScheduler(options: { stepBudget?: number } = {}): {
	scheduler: Scheduler;
	runNextTurn: () => boolean;
	pendingTurns: () => number;
} {
	const pending: (() => void)[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep) => void pending.push(runStep),
		...options,
	});
	return {
		scheduler,
		runNextTurn: () => {
			const turn = pending.shift();
			if (turn === undefined) return false;
			turn();
			return true;
		},
		pendingTurns: () => pending.length,
	};
}

/**
 * Cranks up to {@linkcode MAX_TURNS} turns, collecting what any turn throws
 * instead of stopping, and returns whether the scheduler ran out of turns.
 */
function runTurnsCollectingThrows({
	runNextTurn,
	thrown,
}: {
	runNextTurn: () => boolean;
	thrown: unknown[];
}): boolean {
	for (let turn = 0; turn < MAX_TURNS; turn++) {
		try {
			if (!runNextTurn()) return true;
		} catch (error: unknown) {
			thrown.push(error);
		}
	}
	return false;
}

/** Forks `effect` on `scheduler`, with an optional fiber budget, collecting its result. */
function forkAndCollect({
	scheduler,
	effect,
	stepBudget,
}: {
	scheduler: Scheduler;
	effect: Effect<void, number, never>;
	stepBudget?: number;
}): FiberResult<number, never>[] {
	const results: FiberResult<number, never>[] = [];
	const runtime = new Runtime<void>({
		input: undefined,
		config: {
			scheduler,
			fiberConfig: stepBudget === undefined ? undefined : { stepBudget },
		},
	});
	fork(runtime, effect).join((result) => void results.push(result));
	return results;
}

/** A chain of `depth` maps, each nested around the last, counting up from 0. */
function leftNestedMaps(depth: number): Effect<void, number, never> {
	let chain = Success(0);
	for (let level = 0; level < depth; level++) {
		chain = chain.map((n) => n + 1);
	}
	return chain;
}

/** A raw task that throws, as a buggy task handed to `scheduler.run` might. */
function throwingTask(): void {
	throw new Error(TASK_FAILURE);
}

Deno.test("a throwing task leaves the scheduler Running, and a later fiber never runs (today)", () => {
	// Given: a shared scheduler whose next task throws
	const { scheduler, runNextTurn, pendingTurns } = handCrankedScheduler();
	scheduler.run(throwingTask);

	// When: the turn runs
	assertThrows(
		() => runNextTurn(),
		Error,
		TASK_FAILURE,
		"the task's throw should escape the turn",
	);

	// Then: the scheduler is stuck in Running (#215)
	assert(
		scheduler.state.isRunning(),
		"today the scheduler should stay Running after a task throws",
	);

	// When: a fiber is forked on it afterwards
	const results = forkAndCollect({ scheduler, effect: Success(VALUE) });

	// Then: no turn is ever scheduled for it (#215)
	assertEquals(
		pendingTurns(),
		0,
		"today a wedged scheduler should schedule no turn",
	);

	assertEquals(results, [], "today the later fiber should never complete");
});

Deno.test({
	// A throwing task wedges the scheduler: #215
	ignore: true,
	name: "a throwing task doesn't stop later fibers on the same scheduler",
	fn: () => {
		// Given: a shared scheduler whose first task throws
		const { scheduler, runNextTurn } = handCrankedScheduler();
		scheduler.run(throwingTask);

		// When: a fiber is forked after it, and every turn runs
		const results = forkAndCollect({ scheduler, effect: Success(VALUE) });
		const thrown: unknown[] = [];
		const drained = runTurnsCollectingThrows({ runNextTurn, thrown });

		// Then: the scheduler drained, idle, and the fiber succeeded
		assert(drained, "the scheduler should run out of turns");

		assert(scheduler.state.isIdle(), "the scheduler should end Idle");

		assertEquals(
			results,
			[miniResult.Ok(VALUE)],
			"a fiber forked after a throwing task should still complete",
		);
	},
});

Deno.test("a fiber stepBudget of 0 or NaN never takes a step (today)", async (t) => {
	for (const stepBudget of INVALID_BUDGETS) {
		await t.step(String(stepBudget), () => {
			// Given: a fiber with the budget, on a hand-cranked scheduler
			const { scheduler, runNextTurn } = handCrankedScheduler();
			const results = forkAndCollect({
				scheduler,
				effect: Success(VALUE),
				stepBudget,
			});

			// When: a bounded number of turns run
			const thrown: unknown[] = [];
			const drained = runTurnsCollectingThrows({ runNextTurn, thrown });

			// Then: the fiber rescheduled itself every turn and never completed
			// (#216); on sync() this is an endless loop
			assert(!drained, "today the fiber should keep rescheduling itself");

			assertEquals(results, [], "today the fiber should never complete");
		});
	}
});

Deno.test("a scheduler stepBudget of 0 or NaN never runs a task (today)", async (t) => {
	for (const stepBudget of INVALID_BUDGETS) {
		await t.step(String(stepBudget), () => {
			// Given: a hand-cranked scheduler with the budget, and a task
			const { scheduler, runNextTurn } = handCrankedScheduler({ stepBudget });
			const ran: string[] = [];
			scheduler.run(() => void ran.push("task"));

			// When: a bounded number of turns run
			const thrown: unknown[] = [];
			const drained = runTurnsCollectingThrows({ runNextTurn, thrown });

			// Then: every turn ran nothing and scheduled another (#216);
			// on sync() this is an endless loop
			assert(
				!drained,
				"today the scheduler should keep scheduling empty turns",
			);

			assertEquals(ran, [], "today the task should never run");
		});
	}
});

Deno.test({
	// Budgets aren't validated: #216. This encodes the recommended
	// fix, refusing the budget up front; clamping to 1 is the alternative.
	ignore: true,
	name: "a stepBudget of 0 or NaN is refused before any work is scheduled",
	fn: async (t) => {
		for (const stepBudget of INVALID_BUDGETS) {
			await t.step(String(stepBudget), () => {
				// Given: a budget that isn't a positive integer

				// When: a scheduler, or a fiber, is given it

				// Then: it is refused
				assertThrows(
					() => new Scheduler({ schedule: sync(), stepBudget }),
					"a scheduler should refuse a budget that isn't a positive integer",
				);

				assertThrows(() => {
					// Hand-cranked, so an unfixed fork stalls instead of looping forever
					const { scheduler } = handCrankedScheduler();
					forkAndCollect({ scheduler, effect: Success(VALUE), stepBudget });
				}, "a fiber should refuse a budget that isn't a positive integer");
			});
		}
	},
});

Deno.test("a chain of a thousand left-nested maps completes", () => {
	// Given: a thousand maps, each nested around the last
	/** How many maps the chain nests. */
	const DEPTH = 1_000;

	const chain = leftNestedMaps(DEPTH);

	// When: it runs on a sync scheduler
	const results = forkAndCollect({
		scheduler: new Scheduler({ schedule: sync() }),
		effect: chain,
	});

	// Then: every map applied
	assertEquals(
		results,
		[miniResult.Ok(DEPTH)],
		"the chain should count every map",
	);
});

Deno.test({
	// Left-nested chains cost O(n²) and overflow the stack: #219
	ignore: true,
	name: "a chain of ten thousand left-nested maps completes",
	fn: () => {
		// Given: ten thousand maps, each nested around the last
		/** How many maps the chain nests; today it panics with a RangeError. */
		const DEPTH = 10_000;

		const chain = leftNestedMaps(DEPTH);

		// When: it runs on a sync scheduler
		const results = forkAndCollect({
			scheduler: new Scheduler({ schedule: sync() }),
			effect: chain,
		});

		// Then: every map applied
		assertEquals(
			results,
			[miniResult.Ok(DEPTH)],
			"the chain should count every map",
		);
	},
});

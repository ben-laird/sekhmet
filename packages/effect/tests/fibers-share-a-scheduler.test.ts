/**
 * Two long fibers on one budgeted scheduler take turns. A fiber's
 * `stepBudget` bounds the steps it takes per turn, the scheduler's
 * `stepBudget` the tasks it runs per turn, and a hand-cranked schedule
 * function makes every turn visible, so the interleaving is exact.
 * Exercises `@sekhmet/effect`'s effect, fiber, runtime and scheduler.
 */

import {
	type Continuation,
	Deferred,
	Ready,
} from "@sekhmet/effect/continuation";
import { Effect, type EffectResult } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";

/** A turn's worth of work the scheduler handed to its schedule function. */
type PendingTurn = () => void;

/** Turns a test may crank before it is sure the scheduler has stalled. */
const MAX_TURNS = 100;

/**
 * A scheduler whose schedule function only queues each turn, so the test
 * cranks them one at a time with `runNextTurn`.
 */
function handCrankedScheduler({ stepBudget }: { stepBudget: number }): {
	scheduler: Scheduler;
	runNextTurn: () => boolean;
} {
	const pending: PendingTurn[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep) => void pending.push(runStep),
		stepBudget,
	});
	return {
		scheduler,
		runNextTurn: () => {
			const turn = pending.shift();
			if (turn === undefined) return false;
			turn();
			return true;
		},
	};
}

/**
 * An effect that takes `count` steps after its first, logging `<name><step>`
 * on each, then succeeds with `<name> done`.
 */
function countingEffect({
	name,
	count,
	log,
}: {
	name: string;
	count: number;
	log: string[];
}): Effect<void, string, never> {
	return new Effect(() => stepFrom(1));

	function stepFrom(step: number): Continuation<EffectResult<string, never>> {
		if (step > count) return Ready(miniResult.Ok(`${name} done`));
		return Deferred(() => {
			log.push(`${name}${step}`);
			return stepFrom(step + 1);
		});
	}
}

/**
 * Cranks every turn until the scheduler has none left, returning what each
 * turn appended to the log.
 */
function logPerTurn({
	runNextTurn,
	log,
}: {
	runNextTurn: () => boolean;
	log: string[];
}): string[][] {
	const turns: string[][] = [];
	for (let turn = 0; turn < MAX_TURNS; turn++) {
		const before = log.length;
		if (!runNextTurn()) return turns;
		turns.push(log.slice(before));
	}
	throw new Error(`the scheduler still had turns after ${MAX_TURNS}`);
}

Deno.test("two long fibers on one budgeted scheduler take turns and both complete", () => {
	// Given: a scheduler that runs one task per turn, cranked by hand
	/** Tasks the scheduler runs per turn: one fiber's slice. */
	const SCHEDULER_BUDGET = 1;

	const { scheduler, runNextTurn } = handCrankedScheduler({
		stepBudget: SCHEDULER_BUDGET,
	});

	// Given: a runtime whose fibers take two steps per turn
	/** Steps a fiber takes per turn before it reschedules itself. */
	const FIBER_BUDGET = 2;

	const runtime = new Runtime({
		input: undefined,
		config: { scheduler, fiberConfig: { stepBudget: FIBER_BUDGET } },
	});

	// Given: two effects of three logged steps each
	/** Logged steps each effect takes after its first. */
	const STEPS = 3;

	const log: string[] = [];

	// When: both are forked and every turn is cranked
	for (const name of ["a", "b"]) {
		fork(runtime, countingEffect({ name, count: STEPS, log })).join(
			(result) => {
				log.push(miniResult.unwrap(result));
			},
		);
	}

	const turns = logPerTurn({ runNextTurn, log });

	// Then: each turn spends one fiber's budget, alternating; a fiber's first
	// step starts its effect and its last completes it, so those log nothing
	// of their own
	assertEquals(
		turns,
		[["a1"], ["b1"], ["a2", "a3"], ["b2", "b3"], ["a done"], ["b done"]],
		"the fibers should alternate turns, each spending its step budget",
	);
});

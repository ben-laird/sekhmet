/**
 * A fiber forked with `ctx.fork` has no link to the fiber that forked it:
 * cancelling the parent leaves its children running, since the package has
 * no structured concurrency. The file also pins `zip`'s orphan window: zip
 * forks its children one step before it installs the cleanup that cancels
 * them, so a cancel in that gap leaves both running. Exercises
 * `@sekhmet/effect`'s effect, continuation, fiber, runtime and scheduler,
 * on `@std/testing`'s fake time.
 */

import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Fiber, fork } from "@sekhmet/effect/fiber";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import { FakeTime } from "@std/testing/time";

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
	const pending: (() => void)[] = [];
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

/** Cranks turns until the scheduler has none left. */
function runEveryTurn(runNextTurn: () => boolean): void {
	for (let turn = 0; turn < MAX_TURNS; turn++) {
		if (!runNextTurn()) return;
	}
	throw new Error(`the scheduler still had turns after ${MAX_TURNS}`);
}

/**
 * A parent that forks `child` with `ctx.fork`, hands the child fiber to
 * `onChild`, then waits until it is cancelled, logging `parent released`.
 */
function parentOf<T>({
	child,
	onChild,
	log,
}: {
	child: Effect<void, T, never>;
	onChild: (fiber: Fiber<void, T, never>) => void;
	log: string[];
}): Effect<void, never, never> {
	return new Effect((_input, ctx) => {
		onChild(Fiber.fromMini(ctx.fork<void, T, never>(child, undefined)));
		return Async(() => () => void log.push("parent released"));
	});
}

/**
 * A child that logs `<name> started`, then waits until it is cancelled,
 * logging `<name> released`.
 */
function waitingChild({
	name,
	log,
}: {
	name: string;
	log: string[];
}): Effect<void, never, never> {
	return new Effect(() => {
		log.push(`${name} started`);
		return Async(() => () => void log.push(`${name} released`));
	});
}

/**
 * Forks `zip(a, b)` on a scheduler cranked by hand, with one step per
 * fiber turn and one task per scheduler turn, and cranks the two turns
 * that fork the children: the cleanup that cancels them comes a step later.
 */
function zipBetweenForkAndCleanup({ log }: { log: string[] }): {
	zipped: Fiber<void, [left: never, right: never], never>;
	runNextTurn: () => boolean;
} {
	const { scheduler, runNextTurn } = handCrankedScheduler({ stepBudget: 1 });
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler, fiberConfig: { stepBudget: 1 } },
	});
	const zipped = fork(
		runtime,
		waitingChild({ name: "a", log }).zip(waitingChild({ name: "b", log })),
	);
	// Turn one starts zip's effect; turn two forks the children.
	runNextTurn();
	runNextTurn();
	return { zipped, runNextTurn };
}

Deno.test("cancelling a parent leaves the child it forked running", () => {
	// Given: fake time, and a child that succeeds after a delay
	/** How long the child works, in milliseconds. */
	const CHILD_MS = 100;

	/** What the child succeeds with. */
	const CHILD_VALUE = "child done";

	using time = new FakeTime();
	const log: string[] = [];
	const child = new Effect<void, string, never>(() => {
		return Async((resolve) => {
			const timer = setTimeout(() => {
				resolve(Ready(miniResult.Ok(CHILD_VALUE)));
			}, CHILD_MS);
			return () => clearTimeout(timer);
		});
	});

	// Given: a parent that forks the child, on a sync runtime
	const childResults: Result<string, FiberError<never>>[] = [];
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const parent = fork(
		runtime,
		parentOf({
			child,
			onChild: (fiber) => {
				fiber.join((result) => void childResults.push(result));
			},
			log,
		}),
	);

	// When: the parent is cancelled, and the child's delay passes
	parent.cancel();
	time.tick(CHILD_MS);

	// Then: only the parent was released, and the child ran to completion
	assertEquals(
		log,
		["parent released"],
		"cancelling the parent should release only the parent",
	);

	assertEquals(
		childResults,
		[Ok(CHILD_VALUE)],
		"the child should outlive its cancelled parent and succeed",
	);
});

Deno.test("zip cancelled between forking its children and installing its cleanup orphans them (today)", () => {
	// Given: a zip that has forked its children but not installed its cleanup
	const log: string[] = [];
	const { zipped, runNextTurn } = zipBetweenForkAndCleanup({ log });

	// When: the zip is cancelled, and every remaining turn runs
	zipped.cancel();
	runEveryTurn(runNextTurn);

	// Then: both children started, and neither was released (#218)
	assertEquals(
		log,
		["a started", "b started"],
		"today both children keep running after their zip is cancelled",
	);
});

Deno.test({
	// zip orphans children cancelled in the gap: #218
	ignore: true,
	name: "zip cancelled between forking its children and installing its cleanup releases every child it started",
	fn: () => {
		// Given: a zip that has forked its children but not installed its cleanup
		const log: string[] = [];
		const { zipped, runNextTurn } = zipBetweenForkAndCleanup({ log });

		// When: the zip is cancelled, and every remaining turn runs
		zipped.cancel();
		runEveryTurn(runNextTurn);

		// Then: each child that started was released
		const started = log.filter((line) => line.endsWith(" started"));
		const released = log.filter((line) => line.endsWith(" released"));

		assertEquals(
			released.map((line) => line.replace(" released", "")),
			started.map((line) => line.replace(" started", "")),
			"every child the cancelled zip started should be released",
		);
	},
});

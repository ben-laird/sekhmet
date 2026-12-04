/**
 * How a shared scheduler and its fibers fail: a raw task that throws doesn't
 * stop later fibers, and its throw reaches whoever ran the turn; an effect
 * step that returns anything but a continuation ends its fiber `Panicked`; a
 * `stepBudget` that isn't a positive integer or `Infinity` is refused
 * up front; and a long left-nested chain of `map`s completes. The failures
 * run on a hand-cranked schedule with a bounded number of turns, so a stall
 * shows up as a failed assertion rather than a hang.
 * Exercises
 * `@sekhmet/effect`'s continuation, effect, fiber, fiber error, runtime,
 * scheduler and scheduler state.
 */

import { Async, Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";

/** Turns a test cranks before it calls the scheduler stalled. */
const MAX_TURNS = 100;

/** Budgets neither a scheduler nor a fiber accepts. */
const REFUSED_BUDGETS: readonly number[] = [0, -1, 2.5, Number.NaN];

/** What the fiber forked after a failure succeeds with. */
const VALUE = 42;

/** The message the raw task throws with. */
const TASK_FAILURE = "task failed";

/** The name of the panic a fiber ends with when a step returns no continuation. */
const NOT_A_CONTINUATION = "Panic (effect/NotAContinuation)";

/** An object whose every trap throws, as hostile untyped code might return. */
function hostileProxy(): object {
	const refuse = (): never => {
		throw new Error("trap");
	};

	return new Proxy(
		{},
		{ get: refuse, has: refuse, getPrototypeOf: refuse, ownKeys: refuse },
	);
}

/**
 * A scheduler whose schedule function only queues each turn, so the test
 * cranks them one at a time; `pendingTurns` counts the turns not yet run.
 */
function handCrankedScheduler({
	stepBudget = Number.POSITIVE_INFINITY,
}: {
	readonly stepBudget?: number;
} = {}): {
	scheduler: Scheduler;
	runNextTurn: () => boolean;
	pendingTurns: () => number;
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
}): Result<number, FiberError<never>>[] {
	const results: Result<number, FiberError<never>>[] = [];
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

Deno.test("a throwing task doesn't stop later fibers on the same scheduler", () => {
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
		[Ok(VALUE)],
		"a fiber forked after a throwing task should still complete",
	);

	// Then: the throw left the turn, once and unchanged
	assertEquals(
		thrown.map((error) => error instanceof Error && error.message),
		[TASK_FAILURE],
		"the task's throw should reach whoever ran the turn",
	);
});

Deno.test("a task that throws in a turn after a yield doesn't stop later fibers", () => {
	// Given: a scheduler that runs one task per turn, with a task that throws
	// in its second turn, and a fiber in its third
	const { scheduler, runNextTurn } = handCrankedScheduler({ stepBudget: 1 });
	scheduler.run(() => {});
	scheduler.run(throwingTask);
	const results = forkAndCollect({ scheduler, effect: Success(VALUE) });

	// When: every turn runs
	const thrown: unknown[] = [];
	const drained = runTurnsCollectingThrows({ runNextTurn, thrown });

	// Then: the scheduler drained, the throw left its turn, the fiber
	// succeeded, and the scheduler is idle
	assert(drained, "the scheduler should run out of turns");

	assertEquals(
		thrown.map((error) => error instanceof Error && error.message),
		[TASK_FAILURE],
		"the task's throw should leave its turn, once and unchanged",
	);

	assertEquals(results, [Ok(VALUE)], "the later fiber should complete");

	assert(scheduler.state.isIdle(), "the scheduler should end Idle");
});

Deno.test("one task's throw leaves run() unchanged on a sync scheduler, after the burst", () => {
	// Given: a sync scheduler that runs one task per turn, and a task that
	// enqueues one that throws and one after it
	const scheduler = new Scheduler({ schedule: sync(), stepBudget: 1 });
	const failure = new Error(TASK_FAILURE);
	const ran: string[] = [];
	const seed = () => {
		scheduler.run(() => {
			throw failure;
		});
		scheduler.run(() => void ran.push("after"));
	};

	// When: it runs
	const thrown = assertThrows(
		() => scheduler.run(seed),
		Error,
		TASK_FAILURE,
		"the task's throw should leave run()",
	);

	// Then: the very error the task threw left run(), once the task after it
	// had run and the scheduler was idle
	assertStrictEquals(thrown, failure, "the one throw should leave unchanged");

	assertEquals(ran, ["after"], "the task after the throw should run first");

	assert(scheduler.state.isIdle(), "the scheduler should end Idle");
});

Deno.test("tasks that throw on a sync scheduler throw together once it is idle", () => {
	// Given: a sync scheduler, and a task that enqueues two that throw around
	// one that doesn't
	const scheduler = new Scheduler({ schedule: sync(), stepBudget: 1 });
	const ran: string[] = [];
	const seed = () => {
		scheduler.run(throwingTask);
		scheduler.run(() => void ran.push("between"));
		scheduler.run(throwingTask);
	};

	// When: it runs
	const panic = assertThrows(
		() => scheduler.run(seed),
		Panic,
		"2 scheduled tasks threw.",
		"two throws should leave run() as one Panic",
	);

	// Then: its issue holds both throws in order, the other task ran, and the
	// scheduler is idle
	assertEquals(
		panic.name,
		"Panic (effect/SeveralTasksThrew)",
		"the panic should be named after its issue's code",
	);

	const cause = readIssue(panic.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		cause.code(),
		"effect/SeveralTasksThrew",
		"the issue's code should say several tasks threw",
	);

	assertEquals(
		cause.message(),
		"Several scheduled tasks threw.",
		"the issue's message should hold no runtime values",
	);

	const info = cause.value();

	assert(
		typeof info === "object" &&
			info !== null &&
			"thrown" in info &&
			Array.isArray(info.thrown),
		"the issue's value should hold the throws",
	);

	assertEquals(
		info.thrown.map((each) => each instanceof Error && each.message),
		[TASK_FAILURE, TASK_FAILURE],
		"the issue should hold both tasks' throws, in order",
	);

	assertEquals(ran, ["between"], "a task between two throws should run");

	assert(scheduler.state.isIdle(), "the scheduler should end Idle");
});

Deno.test("hostile throws from several tasks still leave as one Panic holding them", () => {
	// Given: a sync scheduler whose two tasks throw objects that throw when read
	const scheduler = new Scheduler({ schedule: sync() });
	const first = hostileProxy();
	const second = hostileProxy();

	// When: it runs them
	const panic = assertThrows(
		() => {
			scheduler.run(() => {
				scheduler.run(() => {
					throw first;
				});
				scheduler.run(() => {
					throw second;
				});
			});
		},
		Panic,
		"2 scheduled tasks threw.",
		"two hostile throws should still leave run() as one Panic",
	);

	// Then: its issue holds the very values thrown, in order
	const info = readIssue(panic.cause)?.value();

	assert(
		typeof info === "object" &&
			info !== null &&
			"thrown" in info &&
			Array.isArray(info.thrown),
		"the issue's value should hold the throws",
	);

	assertStrictEquals(
		info.thrown[0],
		first,
		"the first throw should come first",
	);

	assertStrictEquals(
		info.thrown[1],
		second,
		"the second throw should come second",
	);
});

Deno.test("an effect step that returns anything but a continuation ends its fiber Panicked", async (t) => {
	// Untyped code can return anything where a continuation is due; each case
	// builds such an effect, says what the panic's message names, and
	// `settle` resolves any async work it started.
	const cases: Record<
		string,
		() => {
			effect: Effect<void, number, never>;
			got: string;
			settle: () => void;
		}
	> = {
		"its body": () => {
			return {
				// @ts-expect-error: a body that returns no continuation
				effect: new Effect(() => undefined),
				got: "got undefined",
				settle: () => {},
			};
		},
		"an async body": () => {
			return {
				// @ts-expect-error: an async function returns a Promise
				effect: new Effect(async () => {
					return Ready(miniResult.Ok(await Promise.resolve(VALUE)));
				}),
				got: "got a Promise; an async function can't be a step: use Async",
				settle: () => {},
			};
		},
		"a body that returns a number": () => {
			return {
				// @ts-expect-error: a body that returns a number
				effect: new Effect(() => VALUE),
				got: `got ${VALUE}`,
				settle: () => {},
			};
		},
		"a body that returns a plain object": () => {
			return {
				// @ts-expect-error: a body that returns a plain object
				effect: new Effect(() => ({})),
				got: "got [object Object]",
				settle: () => {},
			};
		},
		"a body that returns a hostile Proxy": () => {
			return {
				// @ts-expect-error: a body that returns a Proxy that throws when read
				effect: new Effect(() => hostileProxy()),
				got: "got an unreadable object",
				settle: () => {},
			};
		},
		"a body that returns a bare result": () => {
			return {
				// @ts-expect-error: a body that returns a result, not Ready(result)
				effect: new Effect(() => miniResult.Ok(VALUE)),
				got: "got a struct that isn't a continuation; wrap a Result in Ready",
				settle: () => {},
			};
		},
		"a deferred step": () => {
			return {
				// @ts-expect-error: a deferred step that returns no continuation
				effect: new Effect(() => Deferred(() => undefined)),
				got: "got undefined",
				settle: () => {},
			};
		},
		"async work resolved at once": () => {
			return {
				effect: new Effect(() => {
					return Async((resolve) => {
						// @ts-expect-error: async work resolved with no continuation
						resolve(undefined);
					});
				}),
				got: "got undefined",
				settle: () => {},
			};
		},
		"async work resolved later": () => {
			let resolveWithNothing = () => {};
			return {
				effect: new Effect(() => {
					return Async((resolve) => {
						resolveWithNothing = () => {
							// @ts-expect-error: async work resolved with no continuation
							resolve(undefined);
						};
					});
				}),
				got: "got undefined",
				settle: () => resolveWithNothing(),
			};
		},
	};

	for (const [source, build] of Object.entries(cases)) {
		await t.step(source, () => {
			// Given: a shared scheduler, a fiber whose step returns no
			// continuation, and a fiber forked after it
			const { scheduler, runNextTurn } = handCrankedScheduler();
			const { effect, got, settle } = build();
			const broken = forkAndCollect({ scheduler, effect });
			const later = forkAndCollect({ scheduler, effect: Success(VALUE) });

			// When: every turn runs, before and after any async work settles
			const thrown: unknown[] = [];
			runTurnsCollectingThrows({ runNextTurn, thrown });
			settle();
			runTurnsCollectingThrows({ runNextTurn, thrown });

			// Then: the fiber ended Panicked with a Panic naming what it got, and
			// nothing left the turn
			const [result] = broken;
			const payload = result?.unwrapErr().unwrapPanicked();

			assert(
				payload instanceof Panic && payload.name === NOT_A_CONTINUATION,
				"the fiber should end Panicked with a NotAContinuation panic",
			);

			assertEquals(
				payload.message,
				`an effect step must return a continuation, ${got}`,
				"the panic should say what the step returned",
			);

			assertEquals(thrown, [], "no throw should leave the turn");

			// Then: the later fiber succeeded and the scheduler is idle
			assertEquals(later, [Ok(VALUE)], "the later fiber should complete");

			assert(scheduler.state.isIdle(), "the scheduler should end Idle");
		});
	}
});

Deno.test("a NotAContinuation panic carries an effect/NotAContinuation issue holding what the step returned", () => {
	// Given: a fiber whose body returns a plain object
	/** What the body returns instead of a continuation. */
	const RETURNED = { not: "a continuation" };

	const { scheduler, runNextTurn } = handCrankedScheduler();
	// @ts-expect-error: a body that returns a plain object
	const effect: Effect<void, number, never> = new Effect(() => RETURNED);
	const broken = forkAndCollect({ scheduler, effect });

	// When: its turns run
	const thrown: unknown[] = [];
	runTurnsCollectingThrows({ runNextTurn, thrown });

	// Then: the panic's cause is the issue, with a neutral message and the value
	const [result] = broken;
	const payload = result?.unwrapErr().unwrapPanicked();

	assert(
		payload instanceof Panic,
		"the fiber should end Panicked with a Panic",
	);

	const cause = readIssue(payload.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		cause.code(),
		"effect/NotAContinuation",
		"the issue's code should say the step returned no continuation",
	);

	assertEquals(
		cause.message(),
		"An effect step must return a continuation.",
		"the issue's message should state the rule, with no values",
	);

	assertEquals(
		cause.value(),
		{ returned: RETURNED },
		"the issue should hold what the step returned",
	);
});

Deno.test("an invalid stepBudget is refused before any work is scheduled", async (t) => {
	for (const stepBudget of REFUSED_BUDGETS) {
		await t.step(String(stepBudget), () => {
			// Given: a budget that is neither a positive integer nor Infinity

			// When: a scheduler, or a fiber's runtime, is given it

			// Then: it panics
			assertThrows(
				() => new Scheduler({ schedule: sync(), stepBudget }),
				Panic,
				"a scheduler's stepBudget must be a positive integer or Infinity",
				"a scheduler should refuse an invalid budget",
			);

			// Hand-cranked, so an accepted budget stalls instead of looping forever
			const { scheduler, pendingTurns } = handCrankedScheduler();

			assertThrows(
				() => forkAndCollect({ scheduler, effect: Success(VALUE), stepBudget }),
				Panic,
				"a fiber's stepBudget must be a positive integer or Infinity",
				"a fiber should refuse an invalid budget",
			);

			assertEquals(
				pendingTurns(),
				0,
				"a refused fiber should schedule no turn on the scheduler",
			);
		});
	}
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
	assertEquals(results, [Ok(DEPTH)], "the chain should count every map");
});

Deno.test("a chain of ten thousand left-nested maps completes", () => {
	// Given: ten thousand maps, each nested around the last
	/** How many maps the chain nests. */
	const DEPTH = 10_000;

	const chain = leftNestedMaps(DEPTH);

	// When: it runs on a sync scheduler
	const results = forkAndCollect({
		scheduler: new Scheduler({ schedule: sync() }),
		effect: chain,
	});

	// Then: every map applied
	assertEquals(results, [Ok(DEPTH)], "the chain should count every map");
});

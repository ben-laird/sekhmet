/**
 * The main `Fiber`: a mini fiber whose `join` and `joinEffect` hand out main
 * `Result`s and `FiberError`s, while the user's own values and errors, what a
 * mini reader of the same fiber sees, and the steps a wait takes, stay as they
 * are.
 */

import { Err, Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { matrix } from "@sekhmet/matrix";
import { getStructParams } from "@sekhmet/primordials/struct";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { stub } from "@std/testing/mock";
import { assertType, type IsExact } from "@std/testing/types";
import * as concurrency from "@/src/concurrency/mod.ts";
import { Async, Ready } from "@/src/continuation/main/mod.ts";
import { Effect, Failure, Success } from "@/src/effect/main/mod.ts";
import type * as miniEffect from "@/src/effect/mini/mod.ts";
import {
	Cancelled,
	Failed,
	type FiberError,
	Panicked,
} from "@/src/fiber-error/main/mod.ts";
import * as miniFiberError from "@/src/fiber-error/mini/mod.ts";
import { FiberState } from "@/src/fiber-state/main/mod.ts";
import { Runtime } from "@/src/runtime/runtime.ts";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { microtask, sync } from "@/src/scheduler/schedules.ts";
import * as mini from "../mini/mod.ts";
import { Fiber, fork } from "./mod.ts";

/** How a joined fiber ends. */
type Ending = "succeeds" | "fails" | "throws" | "is cancelled";

/** When a fiber is joined. */
type JoinTime = "while suspended" | "once complete";

/** An effect that ends a fiber one way, and the main result a joiner sees. */
interface End {
	readonly effect: () => Effect<void, number, string>;
	readonly result: Result<number, FiberError<string>>;
}

/** How each ending ends a fiber: with `value`, `error` or a throw of `bug`. */
function endings({
	value,
	error,
	bug,
}: {
	value: number;
	error: string;
	bug: Error;
}): Record<Ending, End> {
	return {
		succeeds: { effect: () => Success(value), result: Ok(value) },
		fails: { effect: () => Failure(error), result: Err(Failed(error)) },
		throws: { effect: () => throwing(bug), result: Err(Panicked(bug)) },
		"is cancelled": {
			effect: () => untilCancelled(),
			result: Err(Cancelled()),
		},
	};
}

/** A runtime on the sync schedule, so each fiber runs as soon as it can. */
function syncRuntime(): Runtime<void> {
	return new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
}

/** The result of a fiber that has completed, as `join` hands it out. */
function outcome<T, E>(fiber: Fiber<void, T, E>): Result<T, FiberError<E>> {
	const results: Result<T, FiberError<E>>[] = [];
	fiber.join((result) => void results.push(result));
	const [result] = results;

	assert(result !== undefined, "the fiber should complete synchronously");

	return result;
}

/** An effect that waits until its fiber is cancelled. */
function untilCancelled<T, E>(): Effect<void, T, E> {
	return new Effect(() => Async(() => () => {}));
}

/** An effect that throws `exception`: a bug, which panics its fiber. */
function throwing<T, E>(exception: unknown): Effect<void, T, E> {
	return new Effect(() => {
		throw exception;
	});
}

/** How many callbacks wait for a suspended fiber to complete. */
function waitingCallbacks<T, E>(fiber: Fiber<void, T, E>): number {
	const state = FiberState.fromMini(getStructParams(fiber).fiberState);

	return state.expectSuspended("the fiber should wait").finalizers.length;
}

/** Each form of joining a fiber as an effect. */
const JOINS: Record<
	"mini" | "main" | "concurrency",
	<T, E>(fiber: Fiber<void, T, E>) => miniEffect.Effect<void, T, unknown>
> = {
	mini: (fiber) => mini.joinEffect(fiber),
	main: (fiber) => fiber.joinEffect(),
	concurrency: (fiber) => concurrency.joinEffect(fiber),
};

/**
 * The steps a fiber takes to run `effect`, as scheduler turns of one step:
 * until it ends, or waits, then (after `wake`) until it ends.
 */
function stepsToRun<T, E>({
	effect,
	wake,
}: {
	effect: miniEffect.Effect<void, T, E>;
	wake: () => void;
}): { beforeWake: number; afterWake: number; ended: boolean } {
	const turns: (() => void)[] = [];
	const runtime = new Runtime<void>({
		input: undefined,
		config: {
			scheduler: new Scheduler({
				schedule: (runTurn) => void turns.push(runTurn),
				stepBudget: 1,
			}),
			fiberConfig: { stepBudget: 1 },
		},
	});
	let ended = false;
	fork(runtime, effect).join(() => {
		ended = true;
	});
	const runTurns = (): number => {
		let steps = 0;
		while (!ended) {
			const runTurn = turns.shift();
			if (runTurn === undefined) break;
			runTurn();
			steps++;
		}

		return steps;
	};
	const beforeWake = runTurns();
	wake();
	const afterWake = runTurns();

	return { beforeWake, afterWake, ended };
}

/**
 * Which ends first on one microtask scheduler whose fibers take `stepBudget`
 * steps a turn: a fiber waiting for a complete one, joined by `join`, or
 * `other`, forked after it.
 */
async function firstToEnd({
	join,
	other,
	stepBudget,
}: {
	join: keyof typeof JOINS;
	other: Effect<void, number, never>;
	stepBudget: number;
}): Promise<string | undefined> {
	const runtime = new Runtime<void>({
		input: undefined,
		config: {
			scheduler: new Scheduler({ schedule: microtask() }),
			fiberConfig: { stepBudget },
		},
	});
	const complete = fork(runtime, Success(0));
	await new Promise<void>((resolve) => complete.join(() => resolve()));
	const ended: string[] = [];
	const fibers = [
		{ name: "waiter", fiber: fork(runtime, JOINS[join](complete)) },
		{ name: "other", fiber: fork(runtime, other) },
	];
	await Promise.all(
		fibers.map(({ name, fiber }) => {
			return new Promise<void>((resolve) => {
				fiber.join(() => {
					ended.push(name);
					resolve();
				});
			});
		}),
	);

	return ended[0];
}

/** A fiber that waits for `release`, then runs `effect`. */
function gatedFiber<T, E>(
	effect: () => Effect<void, T, E>,
): {
	fiber: Fiber<void, T, E>;
	release: () => void;
} {
	const releases: (() => void)[] = [];
	const gate = new Effect<void, undefined, E>(() => {
		return Async((resolve) => {
			releases.push(() => resolve(Ready(miniResult.Ok(undefined))));
		});
	});

	return {
		fiber: fork(
			syncRuntime(),
			gate.andThen(() => effect()),
		),
		release: () => {
			for (const open of releases) open();
		},
	};
}

Deno.test("fork returns a main Fiber that is also a mini Fiber", () => {
	/** What the fiber succeeds with. */
	const VALUE = 42;

	// Given: a synchronous runtime and an effect
	const runtime = syncRuntime();

	// When: forking the effect
	const fiber = fork(runtime, Success(VALUE));

	// Then: the fiber is main and mini, and its join method sees the result
	assertEquals(
		[fiber instanceof Fiber, fiber instanceof mini.Fiber],
		[true, true],
		"fork should hand out a main Fiber that is also a mini Fiber",
	);

	assertEquals(
		outcome(fiber),
		Ok(VALUE),
		"the fiber's join method should see the effect's value",
	);
});

Deno.test("Fiber.join hands out a main Result of a main FiberError", async (t) => {
	/** What the fiber succeeds with. */
	const VALUE = 42;

	/** What the fiber fails with. */
	const OFFLINE = "offline";

	/** What the fiber throws. */
	const BUG = new Error("bug");

	for (const { ending, joinTime } of matrix({
		ending: ["succeeds", "fails", "throws", "is cancelled"] satisfies Ending[],
		joinTime: ["while suspended", "once complete"] satisfies JoinTime[],
	})) {
		await t.step(`a fiber that ${ending}, joined ${joinTime}`, () => {
			// Given: a fiber suspended until it is released, then ending so
			const { effect, result } = endings({
				value: VALUE,
				error: OFFLINE,
				bug: BUG,
			})[ending];
			const { fiber, release } = gatedFiber(effect);
			const seen: Result<number, FiberError<string>>[] = [];

			// When: it ends, joined before or after it does
			if (joinTime === "while suspended") {
				fiber.join((end) => void seen.push(end));
			}
			release();
			if (ending === "is cancelled") fiber.cancel();
			if (joinTime === "once complete") {
				fiber.join((end) => void seen.push(end));
			}

			// Then: the callback has run, once, with main values
			assertEquals(
				seen,
				[result],
				"join should hand its callback the main result, once",
			);
		});
	}
});

Deno.test("Fiber.joinEffect returns a main Effect that chains", async () => {
	/** What the fiber succeeds with. */
	const VALUE = 42;

	/** How long the fiber's work takes, in milliseconds: a later tick. */
	const DELAY_MS = 0;

	/** What the chained map multiplies the fiber's value by. */
	const FACTOR = 10;

	// Given: a fiber that completes on a later tick
	const runtime = syncRuntime();
	const fiber = fork(
		runtime,
		new Effect<void, number, never>(() => {
			return Async((resolve) => {
				const timer = setTimeout(() => {
					resolve(Ready(miniResult.Ok(VALUE)));
				}, DELAY_MS);
				return () => clearTimeout(timer);
			});
		}),
	);

	// When: joining it as an effect and chaining a method
	const joined = fiber.joinEffect().map((n) => n * FACTOR);
	const result = await new Promise<
		Result<number, FiberError<FiberError<never>>>
	>((resolve) => void fork(runtime, joined).join(resolve));

	// Then: the joined effect is a main Effect and carries the value through
	assertInstanceOf(
		joined,
		Effect,
		"joinEffect() should hand out a main Effect",
	);

	assertEquals(
		result,
		Ok(VALUE * FACTOR),
		"the joined effect should carry the fiber's value through the chain",
	);
});

Deno.test("Fiber.joinEffect fails with a main FiberError", async (t) => {
	/** What the fiber succeeds with. */
	const VALUE = 42;

	/** What the fiber fails with. */
	const OFFLINE = "offline";

	/** What the fiber throws. */
	const BUG = new Error("bug");

	for (const { ending, joinTime } of matrix({
		ending: ["fails", "throws", "is cancelled"] satisfies Ending[],
		joinTime: ["while suspended", "once complete"] satisfies JoinTime[],
	})) {
		await t.step(`a fiber that ${ending}, joined ${joinTime}`, () => {
			// Given: a fiber suspended until it is released, then ending so
			const { effect, result } = endings({
				value: VALUE,
				error: OFFLINE,
				bug: BUG,
			})[ending];
			const { fiber, release } = gatedFiber(effect);
			const end = () => {
				release();
				if (ending === "is cancelled") fiber.cancel();
			};

			// Given: an effect waiting on it, which reads the error it fails with
			const seen: FiberError<string>[] = [];
			const waiting = fiber.joinEffect().inspectError((error) => {
				seen.push(error);
			});

			// When: the effect runs before or after the fiber ends
			if (joinTime === "once complete") end();
			const waiter = fork(syncRuntime(), waiting);
			if (joinTime === "while suspended") end();

			// Then: it failed with the main error, read once
			assertEquals(
				seen,
				[result.unwrapErr()],
				"joinEffect's error should be a main FiberError, read once",
			);

			assertEquals(
				outcome(waiter),
				Err(Failed(result.unwrapErr())),
				"the waiting fiber should fail with that error as its own",
			);
		});
	}
});

Deno.test("Fiber.joinEffect joins nothing until the effect runs", () => {
	// Given: a suspended fiber
	const fiber = fork(syncRuntime(), untilCancelled<number, string>());

	// When: it is joined as an effect, which then runs
	const waiting = fiber.joinEffect();
	const beforeItRuns = waitingCallbacks(fiber);
	fork(syncRuntime(), waiting);
	const onceItRuns = waitingCallbacks(fiber);

	// Then: only running the effect joined the fiber, once
	assertEquals(
		[beforeItRuns, onceItRuns],
		[0, 1],
		"joinEffect should join the fiber only when its effect runs",
	);
});

Deno.test("main joinEffect takes the steps mini's does", async (t) => {
	/** What the fiber succeeds with. */
	const VALUE = 42;

	/** What the fiber fails with. */
	const OFFLINE = "offline";

	/** What the fiber throws. */
	const BUG = new Error("bug");

	for (const { ending, joinTime } of matrix({
		ending: ["succeeds", "fails", "throws", "is cancelled"] satisfies Ending[],
		joinTime: ["while suspended", "once complete"] satisfies JoinTime[],
	})) {
		await t.step(`a fiber that ${ending}, joined ${joinTime}`, () => {
			// Given: a wait for a fiber, joined before or after it ends so
			const stepsWith = (join: keyof typeof JOINS) => {
				const { effect } = endings({
					value: VALUE,
					error: OFFLINE,
					bug: BUG,
				})[ending];
				const { fiber, release } = gatedFiber(effect);
				const end = () => {
					release();
					if (ending === "is cancelled") fiber.cancel();
				};
				if (joinTime === "once complete") end();

				return stepsToRun({
					effect: JOINS[join](fiber),
					wake: joinTime === "while suspended" ? end : () => {},
				});
			};

			// When: each form's wait runs, one step a turn
			const miniSteps = stepsWith("mini");
			const mainSteps = stepsWith("main");
			const concurrencySteps = stepsWith("concurrency");

			// Then: both main ones took the steps mini's took, and ended
			assert(miniSteps.ended, "the wait should end");

			assertEquals(
				mainSteps,
				miniSteps,
				"the method should take the steps mini's joinEffect takes",
			);

			assertEquals(
				concurrencySteps,
				miniSteps,
				"concurrency's joinEffect should take the steps mini's takes",
			);
		});
	}
});

Deno.test("main joinEffect ends in the order mini's does, at any step budget", async (t) => {
	/** Step budgets that end a waiting fiber's turn at different steps. */
	const STEP_BUDGETS = [1, 2, 3, 4, 1024];

	/** Effects forked after the wait, of different lengths. */
	const others = {
		"a Success": () => Success(0),
		"a Success with one map": () => Success(0).map((n) => n),
	};

	for (const stepBudget of STEP_BUDGETS) {
		for (const [name, other] of Object.entries(others)) {
			await t.step(`${name}, at a budget of ${stepBudget}`, async () => {
				// Given: a wait for a complete fiber, and a fiber forked after it

				// When: each form's wait races it
				const [miniFirst, mainFirst, concurrencyFirst] = await Promise.all([
					firstToEnd({ join: "mini", other: other(), stepBudget }),
					firstToEnd({ join: "main", other: other(), stepBudget }),
					firstToEnd({ join: "concurrency", other: other(), stepBudget }),
				]);

				// Then: the same one ends first
				assertEquals(
					mainFirst,
					miniFirst,
					"the method's wait should end when mini's does",
				);

				assertEquals(
					concurrencyFirst,
					miniFirst,
					"concurrency's wait should end when mini's does",
				);
			});
		}
	}
});

Deno.test("Fiber.join and joinEffect leave the user's own values as they are", () => {
	/** What the fiber throws. */
	const BUG = new Error("bug");

	// Given: a value and an error that are the user's own mini enums
	const value = miniResult.Ok(0);
	const error = miniFiberError.Failed("");
	const runtime = syncRuntime();
	const failing = fork(runtime, Failure(error));
	const panicking = fork(runtime, throwing<number, string>(BUG));

	// When: fibers that end with them, or throw, are joined
	const succeeded = outcome(fork(runtime, Success(value)));
	const failed = outcome(failing);
	const panicked = outcome(panicking);

	// When: they are joined as effects
	const joinedFailed = outcome(fork(runtime, failing.joinEffect()));
	const joinedPanicked = outcome(fork(runtime, panicking.joinEffect()));

	// Then: only the Result and FiberError around them were converted
	assertStrictEquals(
		succeeded.unwrap(),
		value,
		"the fiber's value should be the user's own",
	);

	assertStrictEquals(
		failed.unwrapErr().unwrapFailed(),
		error,
		"the fiber's typed error should be the user's own",
	);

	assertStrictEquals(
		panicked.unwrapErr().unwrapPanicked(),
		BUG,
		"the fiber's exception should be what it threw",
	);

	assertStrictEquals(
		joinedFailed.unwrapErr().unwrapFailed().unwrapFailed(),
		error,
		"joinEffect should keep the user's typed error",
	);

	assertStrictEquals(
		joinedPanicked.unwrapErr().unwrapFailed().unwrapPanicked(),
		BUG,
		"joinEffect should keep what the fiber threw",
	);
});

Deno.test("main and mini joiners of one fiber each see their own form", () => {
	/** What the fiber fails with. */
	const OFFLINE = "offline";

	// Given: a failed mini fiber, as `ctx.fork` gives, and a main view of it
	const miniFiber = mini.fork(syncRuntime(), Failure(OFFLINE));
	const view = Fiber.fromMini(miniFiber);

	// When: it is joined through main, and through mini by either form
	const seenByMain = outcome(view);
	const seenByMini: unknown[] = [];
	mini.join(miniFiber, (result) => void seenByMini.push(result));
	mini.join(view, (result) => void seenByMini.push(result));

	// Then: main's joiner sees main values, and mini's join sees mini ones
	assertEquals(
		seenByMain,
		Err(Failed(OFFLINE)),
		"main's join should hand out main values",
	);

	const miniEnd = miniResult.Err(miniFiberError.Failed(OFFLINE));

	assertEquals(
		seenByMini,
		[miniEnd, miniEnd],
		"mini's join should hand out mini values, even for a main fiber",
	);

	assertStrictEquals(
		Fiber.fromMini(view),
		view,
		"fromMini should return a main fiber unchanged",
	);
});

Deno.test("a throw in a join callback behaves as it does in mini", async (t) => {
	/** What the joining callback throws. */
	const BUG = new Error("bug");

	await t.step("a complete fiber throws it to the caller of join", () => {
		// Given: a fiber that has completed
		const fiber = fork(syncRuntime(), Success(0));

		// When: it is joined with a callback that throws
		const join = () => {
			fiber.join(() => {
				throw BUG;
			});
		};

		// Then: the caller of join sees the throw, unchanged
		const thrown = assertThrows(
			join,
			Error,
			BUG.message,
			"a complete fiber's join should throw what its callback throws",
		);

		assertStrictEquals(thrown, BUG, "the throw should pass through unchanged");
	});

	await t.step("a waiting fiber logs it and runs the other callbacks", () => {
		// Given: a waiting fiber joined by a callback that throws, then another
		using errorLog = stub(console, "error");
		const fiber = fork(syncRuntime(), untilCancelled<number, string>());
		const seen: Result<number, FiberError<string>>[] = [];
		fiber.join(() => {
			throw BUG;
		});
		fiber.join((result) => void seen.push(result));

		// When: the fiber is cancelled
		fiber.cancel();

		// Then: the throw was logged, and the other callback saw the result
		assertEquals(
			errorLog.calls.map((call) => call.args),
			[["Fiber finalizer threw:", BUG]],
			"the throw should be logged once, unchanged",
		);

		assertEquals(
			seen,
			[Err(Cancelled<string>())],
			"the next callback should still see the main result",
		);
	});
});

Deno.test("Fiber.cancel completes a suspended fiber as cancelled", () => {
	// Given: a fiber suspended on an effect that never resolves
	let cleanedUp = false;
	const fiber = fork(
		syncRuntime(),
		new Effect<void, number, never>(() => {
			return Async(() => () => {
				cleanedUp = true;
			});
		}),
	);

	// When: cancelling it
	fiber.cancel();

	// Then: the fiber completed as Cancelled
	assertEquals(
		outcome(fiber),
		Err(Cancelled<never>()),
		"cancel() should complete a suspended fiber as Cancelled",
	);

	assertEquals(
		cleanedUp,
		true,
		"cancel() should run the suspended work's cleanup",
	);
});

Deno.test("main Fiber's types name main values, and keep mini's variance", () => {
	/** The typed failures the fiber may end with: a union. */
	type LookupError = "not found" | "denied";

	// Given: a main fiber with a union of typed errors
	const fiber: Fiber<void, number, LookupError> = fork(
		syncRuntime(),
		new Effect<void, number, LookupError>(() => Ready(miniResult.Ok(0))),
	);

	// When / Then: join and joinEffect name the main classes, over the union
	assertType<
		IsExact<
			Parameters<typeof fiber.join>[0],
			(result: Result<number, FiberError<LookupError>>) => void
		>
	>(true);

	assertType<
		IsExact<
			ReturnType<typeof fiber.joinEffect>,
			Effect<unknown, number, FiberError<LookupError>>
		>
	>(true);

	// Then: a mini finalizer still fits, since a main result is a mini one
	const finalizer: mini.Finalizer<number, LookupError> = () => {};
	fiber.join(finalizer);

	// Then: a main fiber is a mini one, and not the other way around
	const asMini: mini.Fiber<void, number, LookupError> = fiber;

	// @ts-expect-error a mini fiber has none of main's methods
	const asMain: Fiber<void, number, LookupError> = asMini;

	// Then: its value and error neither widen nor narrow, as in mini
	// @ts-expect-error the value type doesn't widen
	const widerValue: Fiber<void, number | string, LookupError> = fiber;

	// @ts-expect-error the value type doesn't narrow
	const narrowerValue: Fiber<void, 0, LookupError> = fiber;

	// @ts-expect-error the error type doesn't widen
	const widerError: Fiber<void, number, string> = fiber;

	// @ts-expect-error the error type doesn't narrow
	const narrowerError: Fiber<void, number, "denied"> = fiber;

	for (const same of [
		asMain,
		widerValue,
		narrowerValue,
		widerError,
		narrowerError,
	]) {
		assertStrictEquals(
			same,
			fiber,
			"the assignments are type tests; each should be the same fiber",
		);
	}
});

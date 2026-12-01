/**
 * How a fiber runs `Chained` steps: in order, each in a step of its own, an
 * operator costing two steps whichever way it goes. What a first step throws
 * reaches the next step as an `ExceptionOccurred`, and so does an output that
 * isn't a continuation; a first step that cancels its fiber never reaches the
 * next step, and one opened twice runs once. Exercises `@sekhmet/effect`'s
 * continuation, effect, fiber, runtime and scheduler.
 */

import {
	Async,
	Chained,
	type ChainedContinuation,
	type ChainedSteps,
	Continuation,
	Deferred,
	Ready,
} from "@sekhmet/effect/continuation";
import {
	Effect,
	type EffectResult,
	Failure,
	Success,
} from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import { Cancelled, type FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";

/** How an effect that succeeds or fails with a number ends. */
type NumberResult = EffectResult<number, number>;

/** One step of such an effect. */
type Output = Continuation<NumberResult>;

/** Forks `effect` on a sync scheduler, collecting its result. */
function forkAndCollect<T, E>(
	effect: Effect<void, T, E>,
): Result<T, FiberError<E>>[] {
	const results: Result<T, FiberError<E>>[] = [];
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	fork(runtime, effect).join((result) => void results.push(result));
	return results;
}

/** How many steps a fiber takes to run `effect`, as tasks of one step each. */
function countSteps<T, E>(effect: Effect<void, T, E>): number {
	let steps = 0;
	const pending: (() => void)[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep) => void pending.push(runStep),
		stepBudget: 1,
	});
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler, fiberConfig: { stepBudget: 1 } },
	});
	fork(runtime, effect);

	for (let turn = pending.shift(); turn; turn = pending.shift()) {
		steps++;
		turn();
	}
	return steps;
}

/** An effect that takes `count` steps after its first, then succeeds with 0. */
function worker(count: number): Effect<void, number, number> {
	return new Effect(() => stepFrom(count));

	function stepFrom(left: number): Output {
		if (left === 0) return Ready(miniResult.Ok(0));
		return Deferred(() => stepFrom(left - 1));
	}
}

/** Wraps `work` in `depth` operators. */
function under({
	work,
	depth,
	wrap,
}: {
	work: Effect<void, number, number>;
	depth: number;
	wrap: (inner: Effect<void, number, number>) => Effect<void, number, number>;
}): Effect<void, number, number> {
	let chain = work;
	for (let level = 0; level < depth; level++) chain = wrap(chain);
	return chain;
}

/** An effect typed to fail with a number, though this one doesn't. */
function zero(): Effect<void, number, number> {
	return Success(0);
}

/** An effect typed to succeed with a number, though this one fails. */
function failing(): Effect<void, number, number> {
	return Failure(0);
}

/** What untyped code may hand over where an output belongs. */
function missingOutput(): Output {
	return Reflect.get({}, "missing");
}

Deno.test("a fiber runs a hand-composed Chained in order, one step at a time", () => {
	// Given: three pieces of work chained by hand, the first two chained inside
	const ran: string[] = [];
	const first: ChainedSteps<number, number, NumberResult> = {
		firstStep: () => {
			ran.push("first");
			return Deferred(() => {
				ran.push("first, again");
				return Ready(miniResult.Ok(1));
			});
		},
		nextStep: (result) => {
			ran.push("second");
			return Ready(result);
		},
	};
	const work = new Effect<void, number, number>(() => {
		return Chained({
			firstStep: () => Chained(first),
			nextStep: (result) => {
				ran.push("third");
				return Ready(result);
			},
		});
	});

	// When: a fiber runs it
	const results = forkAndCollect(work);

	// Then: each ran once, in order, and the last one's value came out
	assertEquals(
		ran,
		["first", "first, again", "second", "third"],
		"every step should run once, innermost first",
	);

	assertEquals(
		results,
		[Ok(1)],
		"the fiber should succeed with the last step's value",
	);
});

Deno.test("a Chained that opens its steps twice runs its first step once", async (t) => {
	for (const depth of [0, 1]) {
		await t.step(`under ${depth} map(s)`, () => {
			// Given: a hand-built Chained that calls its callback twice
			let runs = 0;
			const steps: ChainedSteps<number, number, NumberResult> = {
				firstStep: () => {
					runs++;
					return Ready(miniResult.Ok(0));
				},
				nextStep: Ready,
			};
			const openTwice: ChainedContinuation<NumberResult> = (open) => {
				open(steps);
				return open(steps);
			};
			const work = new Effect<void, number, number>(() => {
				return new Continuation<NumberResult>("Chained", openTwice);
			});

			// When: a fiber runs it
			forkAndCollect(
				under({ work, depth, wrap: (inner) => inner.map(Number) }),
			);

			// Then: its first step ran once
			assertEquals(runs, 1, "opening the steps twice should run them once");
		});
	}
});

Deno.test("a broken output reaches every waiting step as an exception", async (t) => {
	const boom = new Error("boom");
	const broken: Record<string, () => Output> = {
		"no continuation": missingOutput,
		"a step to no continuation": () => Deferred(missingOutput),
		"async work resolved at once with no continuation": () => {
			return Async((resolve) => resolve(missingOutput()));
		},
		"steps that throw when opened": () => {
			return new Continuation<NumberResult>("Chained", () => {
				throw boom;
			});
		},
	};

	for (const [name, output] of Object.entries(broken)) {
		await t.step(name, () => {
			// Given: an effect with that output, watched by two operators
			const seen: string[] = [];
			const watched = new Effect<void, number, number>(output)
				.inspectException(() => seen.push("inner"))
				.map((n) => n + 1)
				.inspectException(() => seen.push("outer"));
			// {}

			// When: it runs
			const results = forkAndCollect(watched);

			// Then: both saw an exception, and the fiber panicked
			assertEquals(
				seen,
				["inner", "outer"],
				"every waiting step should see the exception",
			);

			assertEquals(
				results.map((result) => {
					return result.isErrAnd((error) => error.isPanicked());
				}),
				[true],
				"the fiber should panic",
			);
		});
	}
});

Deno.test("a late resolution with no continuation reaches the waiting step", () => {
	// Given: a fiber suspended on work that keeps its resolver, watched
	const seen: unknown[] = [];
	const resolvers: ((output: Output) => void)[] = [];
	const work = new Effect<void, number, number>(() => {
		return Async((resolve) => void resolvers.push(resolve));
	});
	const results = forkAndCollect(
		work.inspectException((exception) => seen.push(exception)),
	);

	// When: the resolver is called with no continuation
	for (const resolve of resolvers) resolve(missingOutput());

	// Then: the operator saw an exception, and the fiber panicked
	assertEquals(seen.length, 1, "the waiting step should see the exception");

	assertEquals(
		results.map((result) => {
			return result.isErrAnd((error) => error.isPanicked());
		}),
		[true],
		"the fiber should panic, rather than wait for ever",
	);
});

Deno.test("a first step that cancels its own fiber never reaches the next step", async (t) => {
	for (const depth of [1, 2]) {
		await t.step(`under ${depth} map(s)`, () => {
			// Given: work that cancels its fiber and then succeeds, under maps
			const ran: string[] = [];
			const forked: { fiber?: Fiber<void, number, number> } = {};
			const work = new Effect<void, number, number>(() => {
				return Deferred(() => {
					forked.fiber?.cancel();
					return Ready(miniResult.Ok(0));
				});
			});
			const chain = under({
				work,
				depth,
				wrap: (inner) => {
					return inner.map((n) => {
						ran.push("map");
						return n;
					});
				},
			});

			// When: it runs, its first turn held until its fiber is known
			const pending: (() => void)[] = [];
			const scheduler = new Scheduler({
				schedule: (runStep) => void pending.push(runStep),
			});
			const results: Result<number, FiberError<number>>[] = [];
			forked.fiber = fork(
				new Runtime<void>({ input: undefined, config: { scheduler } }),
				chain,
			);
			forked.fiber.join((result) => void results.push(result));
			for (const turn of pending) turn();

			// Then: no map ran, and the fiber stayed cancelled
			assertEquals(
				ran,
				[],
				"a map should not run once the work under it cancelled the fiber",
			);

			assertEquals(
				results,
				[Err(Cancelled<number>())],
				"the fiber should end cancelled",
			);
		});
	}
});

Deno.test("each map costs a fiber two steps, however many surround it", () => {
	// Given: a worker of its own steps, alone and under maps
	/** Steps the worker takes of its own. */
	const WORK = 100;

	/** How many maps surround the worker, each measurement. */
	const MAPS = [1, 10, 100];

	const alone = countSteps(worker(WORK));

	// When: its steps are counted under each number of maps
	const added = MAPS.map((depth) => {
		const wrapped = under({
			work: worker(WORK),
			depth,
			wrap: (inner) => inner.map((n) => n + 1),
		});
		return countSteps(wrapped) - alone;
	});

	// Then: the maps cost two steps each, apart from the worker's own
	assertEquals(
		added,
		MAPS.map((depth) => depth * 2),
		"each map should add two steps, none of them per step of the worker",
	);
});

Deno.test("an operator costs two steps, whether it applies or passes the result on", () => {
	// Given: operators over effects they apply to, and ones they pass on
	/** How many operators surround the effect. */
	const OPERATORS = 10;

	/** Steps an effect takes alone: one to start it, one to complete with it. */
	const ALONE = 2;

	/** Steps each operator adds: one to run its first step, one for its next. */
	const PER_OPERATOR = 2;

	const applied = under({
		work: zero(),
		depth: OPERATORS,
		wrap: (inner) => inner.map((n) => n + 1),
	});
	const passedOn = under({
		work: failing(),
		depth: OPERATORS,
		wrap: (inner) => inner.map((n) => n + 1),
	});
	const recovered = under({
		work: zero(),
		depth: OPERATORS,
		wrap: (inner) => inner.orElse(() => zero()),
	});

	// When: their steps are counted
	const counts = {
		applied: countSteps(applied),
		passedOn: countSteps(passedOn),
		recovered: countSteps(recovered),
		mapOr: countSteps(failing().mapOr(1, (n) => n)),
	};

	// Then: each operator cost the same two steps
	/** What ten operators cost, either way. */
	const TEN = ALONE + OPERATORS * PER_OPERATOR;

	assertEquals(
		counts,
		{
			applied: TEN,
			passedOn: TEN,
			recovered: TEN,
			mapOr: ALONE + PER_OPERATOR,
		},
		"every operator should cost two steps, whether it applies or not",
	);
});

Deno.test("a throw that no step is waiting for completes the fiber in that step", () => {
	// Given: a throwing operator, outermost and under another
	const throwing = (): number => {
		throw new Error("boom");
	};

	// When: their steps are counted
	const outermost = countSteps(zero().map(throwing));
	const inner = countSteps(
		zero()
			.map(throwing)
			.map((n) => n + 1),
	);

	// Then: the outermost throw saved the step that completes with a result
	assertEquals(
		{ outermost, inner },
		{ outermost: 3, inner: 6 },
		"only an outermost throw should skip the step that completes the fiber",
	);
});

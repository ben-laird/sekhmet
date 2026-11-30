/**
 * Chains of any depth run on a constant native stack: the fiber keeps the
 * handlers still waiting for a result, rather than nesting a call for each.
 * Every shape that nests runs a hundred thousand deep, a throw at the bottom
 * of one still reaches its outermost handler, a source that cancels its
 * fiber never reaches its handler, and each operator costs a fiber the same
 * few steps however many surround it. Exercises `@sekhmet/effect`'s
 * concurrency, continuation, effect, fiber, runtime and scheduler.
 */

import { Async, Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import type { FiberResult } from "@sekhmet/effect/fiber-error";
import * as miniFiberError from "@sekhmet/effect/fiber-error/mini";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";

/** How deep each chain nests: far past any engine's native stack. */
const DEPTH = 100_000;

/** Builds an effect `depth` levels deep that succeeds with `depth`. */
type BuildChain = (depth: number) => Effect<void, number, number>;

/** An effect that succeeds with `value` through work resolved while it is set up. */
function resolvedAtOnce(value: number): Effect<void, number, number> {
	return new Effect(() => {
		return Async((resolve) => resolve(Ready(miniResult.Ok(value))));
	});
}

/** Wraps `source` in one more level, `depth` times over. */
function leftNested<T, E>({
	source,
	depth,
	wrap,
}: {
	source: Effect<void, T, E>;
	depth: number;
	wrap: (inner: Effect<void, T, E>, level: number) => Effect<void, T, E>;
}): Effect<void, T, E> {
	let chain = source;
	for (let level = 0; level < depth; level++) chain = wrap(chain, level);
	return chain;
}

/** A source whose effects can fail with a number, though this one doesn't. */
function zero(): Effect<void, number, number> {
	return Success(0);
}

/** Counts up from `from` to `to`, each step chosen by the one before it. */
function countUp({
	from,
	to,
	step,
}: {
	from: number;
	to: number;
	step: (value: number) => Effect<void, number, number>;
}): Effect<void, number, number> {
	return step(from).andThen((value) => {
		if (value === to) return Success(value);
		return countUp({ from: value + 1, to, step });
	});
}

/** Fails until it has been tried `tries` times, retrying on each failure. */
function retryUntil({
	tries,
	tried = 0,
}: {
	tries: number;
	tried?: number;
}): Effect<void, number, number> {
	if (tried === tries) return Success(tried);
	const failing: Effect<void, number, number> = Failure(tried + 1);
	return failing.orElse((next) => retryUntil({ tries, tried: next }));
}

/** One more level of each kind in turn, adding one in every one. */
function mixedLevel(
	inner: Effect<void, number, number>,
	level: number,
): Effect<void, number, number> {
	switch (level % 4) {
		case 0:
			return inner.map((n) => n + 1);
		case 1:
			return inner.andThen((n) => resolvedAtOnce(n + 1));
		case 2:
			return zero()
				.andThen(() => inner)
				.map((n) => n + 1);
		// {}
		default:
			return inner
				.andThen((n) => Failure<number, number>(n + 1))
				.orElse((n) => Success<number, number>(n));
		// {}
	}
}

/** Every shape that nests, by name. */
const CHAINS: Record<string, BuildChain> = {
	"left-nested maps": (depth) => {
		return leftNested({
			source: zero(),
			depth,
			wrap: (inner) => inner.map((n) => n + 1),
		});
	},
	"left-nested andThens": (depth) => {
		return leftNested({
			source: zero(),
			depth,
			wrap: (inner) => inner.andThen((n) => Success(n + 1)),
		});
	},
	"right-nested andThens": (depth) => {
		return countUp({ from: 0, to: depth, step: (n) => Success(n) });
	},
	"left- and right-nested operators, mixed": (depth) => {
		return leftNested({ source: zero(), depth, wrap: mixedLevel });
	},
	"left-nested orElses, each failing again": (depth) => {
		const failing: Effect<void, number, number> = Failure(0);
		return leftNested({
			source: failing,
			depth,
			wrap: (inner) => inner.orElse((n) => Failure(n + 1)),
		}).orElse((n) => Success(n));
	},
	"right-nested orElses, retrying": (depth) => retryUntil({ tries: depth }),
	"a failure passing through maps": (depth) => {
		const failing: Effect<void, number, number> = Failure(depth);
		return leftNested({
			source: failing,
			depth,
			wrap: (inner) => inner.map((n) => n + 1),
		}).orElse((n) => Success(n));
	},
	"async steps resolved at once, one after another": (depth) => {
		return countUp({ from: 0, to: depth, step: resolvedAtOnce });
	},
	"async work resolved at once, under maps": (depth) => {
		return leftNested({
			source: resolvedAtOnce(0),
			depth,
			wrap: (inner) => inner.map((n) => n + 1),
		});
	},
	"left-nested zips": (depth) => {
		return leftNested({
			source: zero(),
			depth,
			wrap: (inner) => {
				return inner.zip(Success(1)).map(([left, right]) => left + right);
			},
		});
	},
};

/** Forks `effect` on a sync scheduler, collecting its result. */
function forkAndCollect<T, E>(effect: Effect<void, T, E>): FiberResult<T, E>[] {
	const results: FiberResult<T, E>[] = [];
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

	function stepFrom(
		left: number,
	): ReturnType<typeof Ready<miniResult.Result<number, never>>> {
		if (left === 0) return Ready(miniResult.Ok(0));
		return Deferred(() => stepFrom(left - 1));
	}
}

Deno.test("a chain a hundred thousand deep completes, whatever its shape", async (t) => {
	for (const [name, build] of Object.entries(CHAINS)) {
		await t.step(name, () => {
			// Given: a chain of that shape, DEPTH levels deep
			const chain = build(DEPTH);

			// When: it runs on a sync scheduler
			const results = forkAndCollect(chain);

			// Then: every level ran
			assertEquals(
				results,
				[miniResult.Ok(DEPTH)],
				"the chain should complete, having counted every level",
			);
		});
	}
});

Deno.test("a throw under a deep chain reaches the outermost handler", async (t) => {
	const boom = new Error("boom");
	const throwBoom = (): never => {
		throw boom;
	};
	const throwing: Record<string, Effect<void, number, number>> = {
		"from the source, when invoked": new Effect(throwBoom),
		"from the source, in a later step": new Effect(() => Deferred(throwBoom)),
		"from the source's async setup": new Effect(() => Async(throwBoom)),
		"from the innermost handler": zero().map(throwBoom),
	};

	for (const [name, source] of Object.entries(throwing)) {
		await t.step(name, () => {
			// Given: that throw under DEPTH maps, the outermost handler watching
			const seen: unknown[] = [];
			const chain = leftNested({
				source,
				depth: DEPTH,
				wrap: (inner) => inner.map((n) => n + 1),
			}).inspectException((exception) => seen.push(exception));
			// {}

			// When: it runs
			const results = forkAndCollect(chain);

			// Then: the handler saw the throw, and the fiber panicked with it
			assertEquals(
				seen,
				[boom],
				"the outermost handler should see what the source threw",
			);

			assertEquals(
				results,
				[miniResult.Err(miniFiberError.Panicked<number>(boom))],
				"the fiber should panic with what was thrown",
			);
		});
	}
});

Deno.test("a source that cancels its own fiber never reaches its handler", async (t) => {
	for (const depth of [1, 2]) {
		await t.step(`under ${depth} map(s)`, () => {
			// Given: a source that cancels its fiber and then succeeds, under maps
			const ran: string[] = [];
			const forked: { fiber?: Fiber<void, number, number> } = {};
			const source = new Effect<void, number, number>(() => {
				return Deferred(() => {
					forked.fiber?.cancel();
					return Ready(miniResult.Ok(0));
				});
			});
			const chain = leftNested({
				source,
				depth,
				wrap: (inner) => {
					return inner.map((n) => {
						ran.push("handler");
						return n;
					});
				},
			});

			// When: it runs, its first turn held until its fiber is known
			const pending: (() => void)[] = [];
			const scheduler = new Scheduler({
				schedule: (runStep) => void pending.push(runStep),
			});
			const results: FiberResult<number, number>[] = [];
			forked.fiber = fork(
				new Runtime<void>({ input: undefined, config: { scheduler } }),
				chain,
			);
			forked.fiber.join((result) => void results.push(result));
			for (const turn of pending) turn();

			// Then: no handler ran, and the fiber stayed cancelled
			assertEquals(
				ran,
				[],
				"a handler should not run once its source cancelled the fiber",
			);

			assertEquals(
				results,
				[miniResult.Err(miniFiberError.Cancelled<number>())],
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
		const wrapped = leftNested({
			source: worker(WORK),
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

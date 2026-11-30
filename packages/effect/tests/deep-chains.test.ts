/**
 * Chains of any depth run on a constant native stack: the fiber keeps the next
 * steps still waiting for a result, rather than nesting a call for each. Every
 * shape that nests runs a hundred thousand deep, a throw at the bottom of one
 * still reaches its outermost operator, and async work at the bottom keeps its
 * cleanup, its late resolution and its one-shot resolver. Exercises
 * `@sekhmet/effect`'s continuation, effect, fiber, runtime and scheduler.
 */

import {
	Async,
	type Continuation,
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

/** Wraps `work` in one more level, `depth` times over. */
function leftNested<T, E>({
	work,
	depth,
	wrap,
}: {
	work: Effect<void, T, E>;
	depth: number;
	wrap: (inner: Effect<void, T, E>, level: number) => Effect<void, T, E>;
}): Effect<void, T, E> {
	let chain = work;
	for (let level = 0; level < depth; level++) chain = wrap(chain, level);
	return chain;
}

/** An effect typed to fail with a number, though this one doesn't. */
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
			work: zero(),
			depth,
			wrap: (inner) => inner.map((n) => n + 1),
		});
	},
	"left-nested andThens": (depth) => {
		return leftNested({
			work: zero(),
			depth,
			wrap: (inner) => inner.andThen((n) => Success(n + 1)),
		});
	},
	"right-nested andThens": (depth) => {
		return countUp({ from: 0, to: depth, step: (n) => Success(n) });
	},
	"left- and right-nested operators, mixed": (depth) => {
		return leftNested({ work: zero(), depth, wrap: mixedLevel });
	},
	"left-nested orElses, each failing again": (depth) => {
		const failing: Effect<void, number, number> = Failure(0);
		return leftNested({
			work: failing,
			depth,
			wrap: (inner) => inner.orElse((n) => Failure(n + 1)),
		}).orElse((n) => Success(n));
	},
	"right-nested orElses, retrying": (depth) => retryUntil({ tries: depth }),
	"a failure passing through maps": (depth) => {
		const failing: Effect<void, number, number> = Failure(depth);
		return leftNested({
			work: failing,
			depth,
			wrap: (inner) => inner.map((n) => n + 1),
		}).orElse((n) => Success(n));
	},
	"async steps resolved at once, one after another": (depth) => {
		return countUp({ from: 0, to: depth, step: resolvedAtOnce });
	},
	"async work resolved at once, under maps": (depth) => {
		return leftNested({
			work: resolvedAtOnce(0),
			depth,
			wrap: (inner) => inner.map((n) => n + 1),
		});
	},
	"left-nested zips": (depth) => {
		return leftNested({
			work: zero(),
			depth,
			wrap: (inner) => {
				return inner.zip(Success(1)).map(([left, right]) => left + right);
			},
		});
	},
};

/** Forks `effect` on a sync scheduler, collecting its result. */
function forkAndCollect<T, E>(
	effect: Effect<void, T, E>,
): {
	fiber: Fiber<void, T, E>;
	results: FiberResult<T, E>[];
} {
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const results: FiberResult<T, E>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => void results.push(result));
	return { fiber, results };
}

/** Wraps `work` in `depth` maps, each adding one. */
function underMaps({
	work,
	depth,
}: {
	work: Effect<void, number, number>;
	depth: number;
}): Effect<void, number, number> {
	return leftNested({ work, depth, wrap: (inner) => inner.map((n) => n + 1) });
}

Deno.test("a chain a hundred thousand deep completes, whatever its shape", async (t) => {
	for (const [name, build] of Object.entries(CHAINS)) {
		await t.step(name, () => {
			// Given: a chain of that shape, DEPTH levels deep
			const chain = build(DEPTH);

			// When: it runs on a sync scheduler
			const { results } = forkAndCollect(chain);

			// Then: every level ran
			assertEquals(
				results,
				[miniResult.Ok(DEPTH)],
				"the chain should complete, having counted every level",
			);
		});
	}
});

Deno.test("a throw under a deep chain reaches the outermost operator", async (t) => {
	const boom = new Error("boom");
	const throwBoom = (): never => {
		throw boom;
	};
	const throwing: Record<string, Effect<void, number, number>> = {
		"from the work, when invoked": new Effect(throwBoom),
		"from the work, in a later step": new Effect(() => Deferred(throwBoom)),
		"from the work's async setup": new Effect(() => Async(throwBoom)),
		"from the innermost operator": zero().map(throwBoom),
	};

	for (const [name, work] of Object.entries(throwing)) {
		await t.step(name, () => {
			// Given: that throw under DEPTH maps, the outermost operator watching
			const seen: unknown[] = [];
			const chain = leftNested({
				work,
				depth: DEPTH,
				wrap: (inner) => inner.map((n) => n + 1),
			}).inspectException((exception) => seen.push(exception));
			// {}

			// When: it runs
			const { results } = forkAndCollect(chain);

			// Then: the operator saw the throw, and the fiber panicked with it
			assertEquals(
				seen,
				[boom],
				"the outermost operator should see what was thrown",
			);

			assertEquals(
				results,
				[miniResult.Err(miniFiberError.Panicked<number>(boom))],
				"the fiber should panic with what was thrown",
			);
		});
	}
});

/** What the work's own resolver receives. */
type Output = Continuation<EffectResult<number, number>>;

Deno.test("async work keeps its cleanup, however many operators surround it", async (t) => {
	for (const depth of [0, 1, DEPTH]) {
		await t.step(`under ${depth} map(s)`, () => {
			// Given: a fiber suspended on async work under maps
			let cleanups = 0;
			const work = new Effect<void, number, number>(() => {
				return Async(() => () => cleanups++);
			});
			const { fiber, results } = forkAndCollect(underMaps({ work, depth }));

			// When: the fiber is cancelled
			fiber.cancel();

			// Then: the work's own cleanup ran, once
			assertEquals(cleanups, 1, "the work's cleanup should run exactly once");

			assertEquals(
				results,
				[miniResult.Err(miniFiberError.Cancelled<number>())],
				"the fiber should end cancelled",
			);
		});
	}
});

Deno.test("async work that cancels its fiber while being set up is still cleaned up", async (t) => {
	for (const depth of [0, 1, DEPTH]) {
		await t.step(`under ${depth} map(s)`, () => {
			// Given: work that cancels its own fiber before returning its cleanup
			let cleanups = 0;
			const forked: { fiber?: Fiber<void, number, number> } = {};
			const work = new Effect<void, number, number>(() => {
				return Async(() => {
					forked.fiber?.cancel();
					return () => cleanups++;
				});
			});

			// When: it runs under maps, its first turn held until its fiber is known
			const pending: (() => void)[] = [];
			const scheduler = new Scheduler({
				schedule: (runStep) => void pending.push(runStep),
			});
			const runtime = new Runtime<void>({
				input: undefined,
				config: { scheduler },
			});
			forked.fiber = fork(runtime, underMaps({ work, depth }));
			for (let turn = pending.shift(); turn; turn = pending.shift()) turn();

			// Then: the cleanup it returned ran, once
			assertEquals(cleanups, 1, "the work's cleanup should run exactly once");
		});
	}
});

Deno.test("async work resolved late continues the chain, once", async (t) => {
	for (const depth of [1, DEPTH]) {
		await t.step(`under ${depth} map(s)`, () => {
			// Given: a fiber suspended on work that keeps its resolver
			const resolvers: ((output: Output) => void)[] = [];
			const work = new Effect<void, number, number>(() => {
				return Async((resolve) => void resolvers.push(resolve));
			});
			const { results } = forkAndCollect(underMaps({ work, depth }));

			assertEquals(results, [], "the fiber should wait for its work");

			// When: the resolver is called after the fiber suspended, twice
			for (const resolve of resolvers) {
				resolve(Ready(miniResult.Ok(0)));
				resolve(Ready(miniResult.Ok(1)));
			}

			// Then: every map applied to the first value, and the second was ignored
			assertEquals(
				results,
				[miniResult.Ok(depth)],
				"the chain should continue with the first value alone",
			);
		});
	}
});

Deno.test("async work that throws after resolving panics the fiber, however deep", async (t) => {
	for (const depth of [0, 1, DEPTH]) {
		await t.step(`under ${depth} map(s)`, () => {
			// Given: work that resolves and then throws, the outermost operator watching
			const boom = new Error("boom");
			const seen: unknown[] = [];
			const work = new Effect<void, number, number>(() => {
				return Async((resolve) => {
					resolve(Ready(miniResult.Ok(0)));
					throw boom;
				});
			});

			// When: it runs
			const { results } = forkAndCollect(
				underMaps({ work, depth }).inspectException((exception) => {
					seen.push(exception);
				}),
			);

			// Then: the fiber panicked, and no operator saw a second outcome
			assertEquals(
				results,
				[miniResult.Err(miniFiberError.Panicked<number>(boom))],
				"the fiber should panic with what was thrown",
			);

			assertEquals(
				seen,
				[],
				"an operator should not see a throw from work already resolved",
			);
		});
	}
});

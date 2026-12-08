import * as miniEnum from "@sekhmet/enum/core/mini";
import * as miniResult from "@sekhmet/enum/result/mini";
import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { getStructParams } from "@sekhmet/primordials/struct";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { Deferred, Ready } from "@/src/continuation/main/mod.ts";
import * as miniEffect from "@/src/effect/mini/mod.ts";
import { fork } from "@/src/execution/mod.ts";
import * as miniFiber from "@/src/fiber/mini/mod.ts";
import type * as miniFiberError from "@/src/fiber-error/mini/mod.ts";
import {
	ExecutionContext,
	Runtime,
	type RuntimeConfig,
} from "@/src/runtime/runtime.ts";
import { type ScheduleFn, Scheduler } from "@/src/scheduler/scheduler.ts";
import { sync } from "@/src/scheduler/schedules.ts";

/** A schedule that parks each turn until the test flushes it. */
function manualSchedule(): { schedule: ScheduleFn; flush: () => void } {
	const turns: (() => void)[] = [];
	return {
		schedule: (runStep) => {
			turns.push(runStep);
		},
		flush: () => turns.shift()?.(),
	};
}

function resultOf<I, T, E>(
	fiber: miniFiber.Fiber<I, T, E>,
): miniFiberError.FiberResult<T, E> | undefined {
	let outcome: miniFiberError.FiberResult<T, E> | undefined;
	miniFiber.join(fiber, (result) => {
		outcome = result;
	});
	return outcome;
}

const stateOf = <I, T, E>(fiber: miniFiber.Fiber<I, T, E>): string => {
	return miniEnum.unionKinds(getStructParams(fiber).fiberState);
};

/** An effect that needs `depth` Deferred steps before it is Ready. */
function deepEffect(depth: number): miniEffect.Effect<void, number, never> {
	const build = (n: number): miniEffect.EffectOutput<number, never> => {
		if (n === 0) return Ready(miniResult.Ok(depth));
		return Deferred(() => build(n - 1));
	};
	return new miniEffect.Effect(() => build(depth));
}

Deno.test("Runtime.createContext() shares the runtime's config", () => {
	// Given: a runtime with a config
	const config: RuntimeConfig = {
		scheduler: new Scheduler({ schedule: sync() }),
	};
	const runtime = new Runtime({ input: 1, config });

	// When: creating an execution context
	const ctx = runtime.createContext();

	// Then: the context carries the very same config
	assertInstanceOf(
		ctx,
		ExecutionContext,
		"createContext() should build an ExecutionContext",
	);

	assertStrictEquals(
		getStructParams(ctx).config,
		config,
		"the context should share the runtime's config, not a copy",
	);
});

Deno.test("ExecutionContext.fork() runs the effect with the given input", () => {
	// Given: a context and an effect that echoes its input
	/** The input the forked effect is given. */
	const INPUT = "hello";

	const ctx = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	}).createContext();
	const echo = new miniEffect.Effect<string, string, never>((input) => {
		return Ready(miniResult.Ok(input));
	});

	// When: forking it with an input
	const fiber = ctx.fork(echo, INPUT);

	// Then: the fiber completes with that input
	assertEquals(
		resultOf(fiber),
		miniResult.Ok(INPUT),
		"a forked effect should receive the input given to fork()",
	);
});

Deno.test("ExecutionContext.fork() reuses the parent's config for the child", () => {
	// Given: a context over a specific config
	/** The child's own input, distinct from the parent's. */
	const CHILD_INPUT = "child-input";

	const config: RuntimeConfig = {
		scheduler: new Scheduler({ schedule: sync() }),
	};
	const ctx = new Runtime({ input: 0, config }).createContext();

	// When: forking a child effect
	const fiber = ctx.fork(
		new miniEffect.Effect(() => Ready(miniResult.Ok(1))),
		CHILD_INPUT,
	);

	// Then: the child's runtime has the parent's config and its own input
	const childRuntime = getStructParams(getStructParams(fiber).runtime);

	assertStrictEquals(
		childRuntime.config,
		config,
		"a child fiber's runtime should share its parent's config",
	);

	assertEquals(
		childRuntime.input,
		CHILD_INPUT,
		"a child fiber's runtime should carry the input it was forked with",
	);
});

Deno.test("Effects receive a context that can fork siblings", () => {
	// Given: an effect that forks a child through its context
	/** What the parent effect succeeds with. */
	const PARENT_VALUE = "parent";

	/** The input the child is forked with; the child doubles it. */
	const CHILD_INPUT = 21;

	let child: miniFiber.Fiber<number, number, never> | undefined;
	const parent = new miniEffect.Effect<void, string, never>((_input, ctx) => {
		child = ctx.fork<number, number, never>(
			new miniEffect.Effect((n) => Ready(miniResult.Ok(n * 2))),
			CHILD_INPUT,
		);
		return Ready(miniResult.Ok(PARENT_VALUE));
	});
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: running the parent
	const fiber = fork(runtime, parent);

	// Then: both parent and child complete
	assertEquals(
		resultOf(fiber),
		miniResult.Ok(PARENT_VALUE),
		"the parent fiber should complete with its own value",
	);

	assertEquals(
		child && resultOf(child),
		miniResult.Ok(CHILD_INPUT * 2),
		"the child forked through the context should complete with its doubled input",
	);
});

Deno.test("FiberConfig.stepBudget bounds the steps a fiber takes per scheduling", async (t) => {
	await t.step("budget of 1 yields after every step", () => {
		// Given: a parked scheduler and a fiber budget of one step
		/** Steps a fiber may take per turn. */
		const STEP_BUDGET = 1;

		/** Deferred steps before the effect is Ready, so three steps in all. */
		const DEPTH = 2;

		/** Turns to flush: one per step, plus one to spare. */
		const TURNS = 4;

		const { schedule, flush } = manualSchedule();
		const runtime = new Runtime({
			input: undefined,
			config: {
				scheduler: new Scheduler({ schedule }),
				fiberConfig: { stepBudget: STEP_BUDGET },
			},
		});

		// When: forking a three-step-deep effect and flushing turn by turn
		const fiber = fork(runtime, deepEffect(DEPTH));
		const states = [stateOf(fiber)];
		for (let i = 0; i < TURNS; i++) {
			flush();
			states.push(stateOf(fiber));
		}

		// Then: the fiber advances exactly one step per turn
		assertEquals(
			states,
			["Queued", "Running", "Running", "Running", "Complete"],
			"a one-step budget should advance the fiber one step per turn",
		);

		assertEquals(
			resultOf(fiber),
			miniResult.Ok(DEPTH),
			"the fiber should still complete with the effect's value",
		);
	});

	await t.step("default budget finishes a shallow effect in one turn", () => {
		// Given: a parked scheduler and no fiber config
		/** Deferred steps before the effect is Ready, so three steps in all. */
		const DEPTH = 2;

		const { schedule, flush } = manualSchedule();
		const runtime = new Runtime({
			input: undefined,
			config: { scheduler: new Scheduler({ schedule }) },
		});

		// When: forking a three-step-deep effect and flushing once
		const fiber = fork(runtime, deepEffect(DEPTH));
		flush();

		// Then: it is complete after a single turn
		assertEquals(
			resultOf(fiber),
			miniResult.Ok(DEPTH),
			"the default budget should finish a shallow effect in one turn",
		);
	});
});

Deno.test("Runtime panics on an invalid fiber stepBudget", async (t) => {
	// Given: budgets that are neither a positive integer nor Infinity
	/** Refused budgets, whether or not a fiber would take a step. */
	const REFUSED_BUDGETS: readonly number[] = [
		0,
		-0,
		0.5,
		2.5,
		-0.5,
		-1,
		Number.NEGATIVE_INFINITY,
		Number.NaN,
	];

	for (const stepBudget of REFUSED_BUDGETS) {
		await t.step(Object.is(stepBudget, -0) ? "-0" : String(stepBudget), () => {
			// When: a runtime is built with the budget
			const config: RuntimeConfig = {
				scheduler: new Scheduler({ schedule: sync() }),
				fiberConfig: { stepBudget },
			};
			const panic = assertThrows(
				() => new Runtime({ input: undefined, config }),
				Panic,
				"a fiber's stepBudget must be a positive integer or Infinity",
				"an invalid budget should panic",
			);

			// Then: the panic names the mistake
			assertEquals(
				panic.name,
				"Panic (effect/InvalidStepBudget)",
				"the panic should be named after its issue's code",
			);

			assertEquals(
				readIssue(panic.cause)?.value(),
				{ owner: "fiber", stepBudget },
				"the panic's issue should hold whose budget it is and the budget",
			);
		});
	}
});

Deno.test("ExecutionContext.fork() panics on an invalid stepBudget", () => {
	// Given: a context built straight from a config, with no runtime to check it
	/** The refused budget. */
	const STEP_BUDGET = 0;

	// A parked schedule, so an accepted budget stalls instead of looping forever
	const { schedule } = manualSchedule();
	const ctx = new ExecutionContext({
		config: {
			scheduler: new Scheduler({ schedule }),
			fiberConfig: { stepBudget: STEP_BUDGET },
		},
	});

	// When: it forks an effect

	// Then: the child's runtime refuses the budget
	assertThrows(
		() => ctx.fork(deepEffect(1), undefined),
		Panic,
		"a fiber's stepBudget must be a positive integer or Infinity",
		"a forked child should refuse the context's bad budget",
	);
});

Deno.test("Runtime accepts a positive integer or Infinity as its fiber stepBudget", async (t) => {
	// Given: the least budget, and no limit
	/** Accepted budgets. */
	const ACCEPTED_BUDGETS: readonly number[] = [1, Number.POSITIVE_INFINITY];

	/** Deferred steps before the effect is Ready. */
	const DEPTH = 3;

	for (const stepBudget of ACCEPTED_BUDGETS) {
		await t.step(String(stepBudget), () => {
			// When: forking an effect several steps deep on a sync scheduler
			const runtime = new Runtime({
				input: undefined,
				config: {
					scheduler: new Scheduler({ schedule: sync() }),
					fiberConfig: { stepBudget },
				},
			});
			const fiber = fork(runtime, deepEffect(DEPTH));

			// Then: it completes
			assertEquals(
				resultOf(fiber),
				miniResult.Ok(DEPTH),
				"an accepted budget should run the fiber to completion",
			);
		});
	}
});

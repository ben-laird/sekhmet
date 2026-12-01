/**
 * How a fiber runs `inspectEffect` and `inspectErrorEffect`: the inspecting
 * effect runs after the work and before what follows, on the work's input; it
 * costs four steps where it runs and two where it doesn't, at the same point in
 * main and in mini; a hundred thousand nest; a cancel reaches it. Type tests pin
 * what main accepts until its methods infer as mini's do (#237). Exercises
 * `@sekhmet/effect`'s effect, continuation, fiber, runtime and scheduler.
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
import * as mini from "@sekhmet/effect/effect/mini";
import { fork } from "@sekhmet/effect/fiber";
import { Cancelled } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";

/** An effect that may succeed or fail with a number. */
type Work = Effect<void, number, number>;

/** Wraps an effect in one that inspects how it ended, changing nothing. */
type Inspect = (work: Work) => mini.Effect<void, number, number>;

/** Succeeds with 0. */
const SUCCEEDING: Work = Success(0);

/** Fails with 0. */
const FAILING: Work = Failure(0);

/** Each operator, in each form. */
const INSPECTS: Record<
	"inspectEffect" | "inspectErrorEffect",
	{ main: Inspect; mini: Inspect }
> = {
	inspectEffect: {
		main: (work) => work.inspectEffect(() => SUCCEEDING),
		mini: (work) => mini.inspectEffect(work, () => SUCCEEDING),
	},
	inspectErrorEffect: {
		main: (work) => work.inspectErrorEffect(() => SUCCEEDING),
		mini: (work) => mini.inspectErrorEffect(work, () => SUCCEEDING),
	},
};

/** A runtime whose fibers run `stepBudget` steps a turn, and the turns it waits for. */
function heldRuntime(stepBudget: number): {
	runtime: Runtime<void>;
	runTurns: () => number;
} {
	const pending: (() => void)[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep) => void pending.push(runStep),
		stepBudget: 1,
	});
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler, fiberConfig: { stepBudget } },
	});
	return {
		runtime,
		runTurns: () => {
			let turns = 0;
			for (let turn = pending.shift(); turn; turn = pending.shift()) {
				turns++;
				turn();
			}
			return turns;
		},
	};
}

/** How many steps a fiber takes to run `effect`, as turns of one step each. */
function countSteps(effect: mini.Effect<void, number, number>): number {
	const { runtime, runTurns } = heldRuntime(1);
	fork(runtime, effect);
	return runTurns();
}

/** The order that `effect` and workers of different lengths end in. */
function raceWorkers({
	effect,
	stepBudget,
}: {
	effect: mini.Effect<void, number, number>;
	stepBudget: number;
}): string[] {
	const ended: string[] = [];
	const { runtime, runTurns } = heldRuntime(stepBudget);
	for (const work of [0, 2, 4, 6, 8]) {
		fork(runtime, worker(work)).join(() => ended.push(`worker ${work}`));
	}
	fork(runtime, effect).join(() => ended.push("effect"));
	runTurns();
	return ended;
}

/** An effect that takes `count` steps after its first. */
function worker(count: number): Work {
	return new Effect(() => stepFrom(count));

	function stepFrom(left: number): Continuation<EffectResult<number, number>> {
		if (left === 0) return Ready(miniResult.Ok(0));
		return Deferred(() => stepFrom(left - 1));
	}
}

/** Forks `effect` on a sync scheduler, collecting its result. */
function forkAndCollect<T, E>(effect: Effect<void, T, E>): unknown[] {
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const results: unknown[] = [];
	fork(runtime, effect).join((result) => results.push(result));
	return results;
}

Deno.test("an inspecting effect costs four steps where it runs, and two where it doesn't", async (t) => {
	for (const [name, forms] of Object.entries(INSPECTS)) {
		for (const [form, inspect] of Object.entries(forms)) {
			await t.step(`${form} ${name}`, () => {
				// Given: work that succeeds, and work that fails

				// When: each is inspected, and its steps counted
				const steps = [SUCCEEDING, FAILING].map((work) => {
					return countSteps(inspect(work)) - countSteps(work);
				});

				// Then: it costs four steps on the side it inspects
				assertEquals(
					steps,
					name === "inspectEffect" ? [4, 2] : [2, 4],
					"the side it inspects should cost four steps, the other two",
				);
			});
		}
	}
});

Deno.test("an inspected effect ends at the same point in main and in mini", async (t) => {
	for (const [name, forms] of Object.entries(INSPECTS)) {
		for (const stepBudget of [1, 2, 4]) {
			await t.step(`${name} at a step budget of ${stepBudget}`, () => {
				for (const work of [SUCCEEDING, FAILING]) {
					// Given: workers of different lengths, sharing a scheduler

					// When: main's inspected effect races them, and then mini's
					const main = raceWorkers({ effect: forms.main(work), stepBudget });
					const inMini = raceWorkers({ effect: forms.mini(work), stepBudget });

					// Then: the fibers end in the same order
					assertEquals(
						main,
						inMini,
						"main and mini should end at the same point among other fibers",
					);
				}
			});
		}
	}
});

Deno.test("an inspecting effect runs after the work and before what follows", () => {
	// Given: work, an inspector that takes its time, and a step that follows
	const order: string[] = [];
	const slowly = new Effect<void, void, number>(() => {
		return Deferred(() => {
			order.push("inspected");
			return Ready(miniResult.Ok(undefined));
		});
	});
	const work = SUCCEEDING.inspect(() => void order.push("worked"));

	// When: they run in a chain
	forkAndCollect(
		work.inspectEffect(() => slowly).map(() => order.push("followed")),
	);

	// Then: each waited for the one before it
	assertEquals(
		order,
		["worked", "inspected", "followed"],
		"what follows should wait for the inspecting effect",
	);
});

Deno.test("a hundred thousand inspecting effects run on a constant stack", async (t) => {
	/** How deep each chain nests: far past any engine's native stack. */
	const DEPTH = 100_000;

	let inspected = 0;
	const count = new Effect<void, void, number>(() => {
		inspected++;
		return Ready(miniResult.Ok(undefined));
	});
	const chains: Record<string, { work: Work; wrap: (inner: Work) => Work }> = {
		inspectEffect: {
			work: SUCCEEDING,
			wrap: (inner) => inner.inspectEffect(() => count),
		},
		inspectErrorEffect: {
			work: FAILING,
			wrap: (inner) => inner.inspectErrorEffect(() => count),
		},
	};

	for (const [name, { work, wrap }] of Object.entries(chains)) {
		await t.step(name, () => {
			// Given: work inspected DEPTH times over
			inspected = 0;
			let chain = work;
			for (let level = 0; level < DEPTH; level++) chain = wrap(chain);

			// When: it runs on a sync scheduler
			const results = forkAndCollect(chain);

			// Then: every inspector ran, and it ended as the work did
			assertEquals(inspected, DEPTH, "every level should have inspected");

			assertEquals(
				results,
				forkAndCollect(work),
				"the chain should end as its work does",
			);
		});
	}
});

Deno.test("a cancel reaches the inspecting effect, and ends the fiber", () => {
	// Given: a fiber that waits in an inspecting effect
	let cleanups = 0;
	const waiting = new Effect<void, never, number>(() => {
		return Async(() => () => cleanups++);
	});
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const fiber = fork(
		runtime,
		SUCCEEDING.inspectEffect(() => waiting),
	);
	const results: unknown[] = [];
	fiber.join((result) => results.push(result));

	// When: the fiber is cancelled
	fiber.cancel();

	// Then: the inspecting effect was cleaned up, and the value was dropped
	assertEquals(cleanups, 1, "the inspecting effect's cleanup should run once");

	assertEquals(
		results,
		[Err(Cancelled())],
		"the fiber should end cancelled, not with the work's value",
	);
});

Deno.test("a fiber cancelled before the work ends never inspects it", () => {
	// Given: work that waits, and an inspector that counts
	let inspected = 0;
	const waiting = new Effect<void, number, number>(() => Async(() => {}));
	const counted = waiting.inspectEffect(() => {
		inspected++;
		return SUCCEEDING;
	});
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: its fiber is cancelled
	fork(runtime, counted).cancel();

	// Then: there was nothing to inspect
	assertEquals(inspected, 0, "a cancelled fiber should not inspect");
});

Deno.test("an inspecting effect keeps the value's type and the error's", () => {
	// Given: work that may fail, and effects to inspect it with
	const work = new Effect<{ name: string }, string, "offline">((input) => {
		return Ready(miniResult.Ok(input.name));
	});
	const audit = new Effect<{ name: string }, number, "offline">(() => {
		return Ready(miniResult.Ok(0));
	});

	// When: the value is inspected, and the error
	const byValue = work.inspectEffect(() => audit);
	const byError = work.inspectErrorEffect(() => audit);

	// Then: what the inspector succeeds with is left out
	assertType<
		IsExact<typeof byValue, Effect<{ name: string }, string, "offline">>
	>(true);
	assertType<
		IsExact<typeof byError, Effect<{ name: string }, string, "offline">>
	>(true);

	// When: the inspector can't fail, and reads nothing
	const unfailing = work.inspectEffect(() => Success(0));

	// Then: it fits
	assertType<
		IsExact<typeof unfailing, Effect<{ name: string }, string, "offline">>
	>(true);

	// When: the inspector fails with an unrelated error

	// Then: it doesn't compile
	// @ts-expect-error the inspector must fail as the work does
	work.inspectEffect(() => Failure(404));
});

Deno.test("main's inspectEffect fixes the receiver's input and error, where mini infers them (#237)", () => {
	// Given: work that reads nothing and can't fail, and an inspector that does both
	const audit = new Effect<{ name: string }, number, "offline">(() => {
		return Ready(miniResult.Ok(0));
	});

	// When: mini inspects it
	const inMini = mini.inspectEffect(Success(0), () => audit);

	// Then: the input and the error come from the inspector
	assertType<
		IsExact<typeof inMini, mini.Effect<{ name: string }, number, "offline">>
	>(true);

	// When: main does, with the plain form of the method

	// Then: it doesn't compile until main infers as mini does
	// @ts-expect-error joint inference is wanted here, for I and E (#237)
	Success(0).inspectEffect(() => audit);

	// When: the receiver is annotated with what both need
	const both: Effect<{ name: string }, number, "offline"> = Success(0);

	// Then: it compiles
	assertType<
		IsExact<
			ReturnType<typeof both.inspectEffect>,
			Effect<{ name: string }, number, "offline">
		>
	>(true);
	both.inspectEffect(() => audit);
});

Deno.test("an inspecting effect's value is dropped, whatever it is", () => {
	// Given: an inspector that succeeds with something else
	/** What the work succeeds with. */
	const VALUE = 1;

	// When: it inspects the work
	const results = forkAndCollect(
		Success(VALUE).inspectEffect(() => Success("audited")),
	);

	// Then: the work's value stays
	assertEquals(
		results,
		[Ok(VALUE)],
		"the effect should succeed with the work's value",
	);
});

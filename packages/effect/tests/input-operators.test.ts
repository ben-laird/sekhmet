/**
 * How a fiber runs an effect that reads its input with `ask`, or whose input
 * was changed. Reading costs what a `Success` does; a change takes one step more,
 * at the same point in main and in mini; it nests a hundred thousand deep; a
 * cancel reaches the effect inside, and one that comes first leaves the input
 * unread. Exercises `@sekhmet/effect`'s effect, continuation, fiber, runtime
 * and scheduler.
 */

import {
	Async,
	type Continuation,
	Deferred,
	Ready,
} from "@sekhmet/effect/continuation";
import {
	ask,
	Effect,
	type EffectResult,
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

/** A number to add to, the input of most of the effects here. */
type Input = number;

/** Succeeds with the input it is run with. */
const readInput: Effect<Input, number, never> = ask<Input>();

/** The ways to change `readInput`'s input, by operator and form. */
const CHANGED: Record<
	"mapInput" | "provide",
	Record<"main" | "mini", mini.Effect<Input, number, never>>
> = {
	mapInput: {
		main: readInput.mapInput((input: Input) => input + 1),
		mini: mini.mapInput(readInput, (input: Input) => input + 1),
	},
	provide: {
		main: readInput.provide(1),
		mini: mini.provide(readInput, 1),
	},
};

/** Runs `effect` on tasks of one step each, giving the order that fibers end in. */
function raceWorkers({
	effect,
	stepBudget,
}: {
	effect: mini.Effect<Input, number, never>;
	stepBudget: number;
}): string[] {
	const ended: string[] = [];
	const pending: (() => void)[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep) => void pending.push(runStep),
		stepBudget: 1,
	});
	const runtime = new Runtime<Input>({
		input: 0,
		config: { scheduler, fiberConfig: { stepBudget } },
	});

	for (const work of [0, 1, 2, 3, 4]) {
		fork(runtime, worker(work)).join(() => ended.push(`worker ${work}`));
	}
	fork(runtime, effect).join(() => ended.push("effect"));

	for (let turn = pending.shift(); turn; turn = pending.shift()) turn();
	return ended;
}

/** An effect that takes `count` steps after its first. */
function worker(count: number): Effect<unknown, number, never> {
	return new Effect(() => stepFrom(count));

	function stepFrom(left: number): Continuation<EffectResult<number, never>> {
		if (left === 0) return Ready(miniResult.Ok(0));
		return Deferred(() => stepFrom(left - 1));
	}
}

/** How many steps a fiber takes to run `effect`. */
function countSteps<T, E>(effect: mini.Effect<Input, T, E>): number {
	let steps = 0;
	const pending: (() => void)[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep) => void pending.push(runStep),
		stepBudget: 1,
	});
	const runtime = new Runtime<Input>({
		input: 0,
		config: { scheduler, fiberConfig: { stepBudget: 1 } },
	});
	fork(runtime, effect);

	for (let turn = pending.shift(); turn; turn = pending.shift()) {
		steps++;
		turn();
	}
	return steps;
}

/** A runtime with a scheduler that runs each fiber as far as it goes. */
function syncRuntime(): Runtime<Input> {
	return new Runtime<Input>({
		input: 0,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
}

Deno.test("reading an input costs a fiber what a Success does, in main and in mini", () => {
	// Given: ask in main and in mini, and a Success

	// When: their steps are counted
	const steps = [ask<Input>(), mini.ask<Input>()].map(countSteps);

	// Then: each takes as many as the Success
	assertEquals(
		steps,
		[countSteps(Success(0)), countSteps(Success(0))],
		"ask should cost the steps a Success does",
	);
});

Deno.test("changing an input costs a fiber one step, in main and in mini", async (t) => {
	const alone = countSteps(readInput);
	for (const [operator, forms] of Object.entries(CHANGED)) {
		for (const [form, effect] of Object.entries(forms)) {
			await t.step(`${form} ${operator}`, () => {
				// Given: an effect whose input is changed once, and again
				const twice = mini.mapInput(effect, (input: Input) => input);

				// When: their steps are counted

				// Then: each change added one
				assertEquals(
					[countSteps(effect) - alone, countSteps(twice) - alone],
					[1, 2],
					"each change of input should cost one step",
				);
			});
		}
	}
});

Deno.test("an effect whose input is changed ends at the same point in main and in mini", async (t) => {
	for (const [operator, forms] of Object.entries(CHANGED)) {
		for (const stepBudget of [1, 2, 4]) {
			await t.step(`${operator} at a step budget of ${stepBudget}`, () => {
				// Given: fibers of different lengths, sharing a scheduler with one more

				// When: that one runs main's effect, or mini's
				const main = raceWorkers({ effect: forms.main, stepBudget });
				const inMini = raceWorkers({ effect: forms.mini, stepBudget });

				// Then: the fibers end in the same order
				assertEquals(
					main,
					inMini,
					"main and mini should end at the same point among other fibers",
				);
			});
		}
	}
});

Deno.test("inputs adapted a hundred thousand deep run on a constant stack", async (t) => {
	/** How deep each chain nests: far past any engine's native stack. */
	const DEPTH = 100_000;

	const levels: Record<
		string,
		(
			inner: Effect<Input, number, never>,
			level: number,
		) => Effect<Input, number, never>
	> = {
		"adapted only": (inner) => inner.mapInput((input: Input) => input + 1),
		"provided between adaptations": (inner, level) => {
			if (level % 2 === 0) return inner.map((value) => value + 1);
			return inner
				.map((value) => value + 1)
				.provide(0)
				.mapInput((input: Input) => input);
			// {}
		},
		"adapted between maps": (inner, level) => {
			if (level % 2 === 0) return inner.mapInput((input: Input) => input + 1);
			return inner.map((value) => value + 1);
		},
	};

	for (const [name, wrap] of Object.entries(levels)) {
		await t.step(name, () => {
			// Given: an effect under DEPTH levels, each adding one
			let chain: Effect<Input, number, never> = readInput;
			for (let level = 0; level < DEPTH; level++) chain = wrap(chain, level);

			// When: it runs on a sync scheduler
			const results: unknown[] = [];
			fork(syncRuntime(), chain).join((result) => results.push(result));

			// Then: every level ran
			assertEquals(
				results,
				[Ok(DEPTH)],
				"the chain should complete, having counted every level",
			);
		});
	}
});

Deno.test("cancelling an adapted effect cleans up the work inside it", () => {
	// Given: a fiber suspended on adapted work
	let cleanups = 0;
	const waiting = new Effect<Input, number, never>(() => {
		return Async(() => () => cleanups++);
	});
	const adapted = waiting.mapInput((input: Input) => input);
	const fiber = fork(syncRuntime(), adapted);
	const results: unknown[] = [];
	fiber.join((result) => results.push(result));

	// When: the fiber is cancelled
	fiber.cancel();

	// Then: the work's cleanup ran
	assertEquals(cleanups, 1, "the work's cleanup should run once");

	assertEquals(results, [Err(Cancelled())], "the fiber should end cancelled");
});

Deno.test("a fiber cancelled before it starts never adapts its input", () => {
	// Given: a fiber that hasn't started, whose input would be adapted
	let adapted = 0;
	const pending: (() => void)[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep) => void pending.push(runStep),
	});
	const runtime = new Runtime<Input>({ input: 0, config: { scheduler } });
	const counted = readInput.mapInput((input: Input) => {
		adapted++;
		return input;
	});
	const fiber = fork(runtime, counted);

	// When: it is cancelled, and the scheduler goes on
	fiber.cancel();
	for (let turn = pending.shift(); turn; turn = pending.shift()) turn();

	// Then: the input was left alone
	assertEquals(adapted, 0, "a cancelled fiber should adapt nothing");
});

Deno.test("main's mapInput infers the new input from adapt", () => {
	// Given: an effect that reads a mode
	const readMode = new Effect<"on" | "off", string, never>((mode) => {
		return Ready(miniResult.Ok(mode));
	});

	// When: it is adapted to an object that holds one
	const adapted = readMode.mapInput((config: { mode: "on" | "off" }) => {
		return config.mode;
	});

	// Then: the result reads the object
	assertType<
		IsExact<typeof adapted, Effect<{ mode: "on" | "off" }, string, never>>
	>(true);

	// When: adapt ignores its input, and says what it returns
	// (unannotated, its "on" widens to a string, as in mini: see infers-as-mini)
	const supplied = readMode.mapInput((): "on" | "off" => "on");

	// Then: the result reads nothing
	assertType<IsExact<typeof supplied, Effect<unknown, string, never>>>(true);

	// When: adapt makes something the effect can't read

	// Then: it doesn't compile
	// @ts-expect-error adapt must return a mode
	readMode.mapInput((input: Input) => input);
});

Deno.test("main's provide takes the input the effect reads", () => {
	// Given: an effect that reads a mode
	const readMode = new Effect<"on" | "off", string, never>((mode) => {
		return Ready(miniResult.Ok(mode));
	});

	// When: it is given one
	const supplied = readMode.provide("on");

	// Then: the result reads nothing, so it runs anywhere
	assertType<IsExact<typeof supplied, Effect<unknown, string, never>>>(true);

	const results: unknown[] = [];
	fork(syncRuntime(), supplied).join((result) => results.push(result));

	assertEquals(results, [Ok("on")], "the effect should read what it was given");

	// When: it is given something else

	// Then: it doesn't compile
	// @ts-expect-error the mode is on or off
	readMode.provide("open");
});

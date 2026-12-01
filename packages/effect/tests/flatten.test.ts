/**
 * `flatten` runs the effect another one succeeds with, as `andThen` with the
 * identity does: the same results and the same steps, in main and in mini, on the
 * same input. It nests a hundred thousand deep, and a cancel reaches the inner
 * effect. Type tests pin which nested effects it takes.
 * Exercises `@sekhmet/effect`'s effect, continuation, fiber, runtime and
 * scheduler.
 */

import { Async, Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import * as mini from "@sekhmet/effect/effect/mini";
import { fork } from "@sekhmet/effect/fiber";
import { Cancelled, Failed, Panicked } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";

/** What the effects that read their input read. */
interface Config {
	/** The name they succeed with */
	readonly name: string;
}

/** The config every runtime here holds. */
const CONFIG: Config = { name: "Ada" };

/** The error the inner effect fails with. */
const INNER_ERROR = "inner failed";

/** The error the outer effect fails with. */
const OUTER_ERROR = "outer failed";

/** What the fibers here throw. */
const BOOM = new Error("boom");

/** Succeeds with the config's name. */
const readName = new Effect<Config, string, string>((config) => {
	return Ready(miniResult.Ok(config.name));
});

/** An effect that throws as it starts. */
const throwing = new Effect<Config, never, string>(() => {
	throw BOOM;
});

/** An effect of an effect. */
type Nested = Effect<Config, Effect<Config, string, string>, string>;

/** Every way that a nested effect can end, and how the fiber then does. */
const NESTED: Record<string, { nested: Nested; ends: unknown }> = {
	"an inner value": { nested: Success(readName), ends: Ok(CONFIG.name) },
	"an inner failure": {
		nested: Success(Failure(INNER_ERROR)),
		ends: Err(Failed(INNER_ERROR)),
	},
	"an inner throw": { nested: Success(throwing), ends: Err(Panicked(BOOM)) },
	"an outer failure": {
		nested: Failure(OUTER_ERROR),
		ends: Err(Failed(OUTER_ERROR)),
	},
	"an outer throw": { nested: throwing, ends: Err(Panicked(BOOM)) },
};

/** Forks `effect` on a sync scheduler, collecting its result. */
function forkAndCollect<T, E>(effect: mini.Effect<Config, T, E>): unknown[] {
	const runtime = new Runtime<Config>({
		input: CONFIG,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const results: unknown[] = [];
	fork(runtime, effect).join((result) => results.push(result));
	return results;
}

/** How many steps a fiber takes to run `effect`, as turns of one step each. */
function countSteps<T, E>(effect: mini.Effect<Config, T, E>): number {
	let steps = 0;
	const pending: (() => void)[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep) => void pending.push(runStep),
		stepBudget: 1,
	});
	const runtime = new Runtime<Config>({
		input: CONFIG,
		config: { scheduler, fiberConfig: { stepBudget: 1 } },
	});
	fork(runtime, effect);

	for (let turn = pending.shift(); turn; turn = pending.shift()) {
		steps++;
		turn();
	}
	return steps;
}

Deno.test("flatten ends as andThen with the identity does, in the same steps", async (t) => {
	for (const [name, { nested, ends }] of Object.entries(NESTED)) {
		await t.step(name, () => {
			// Given: the nested effect, flattened in main, in mini and by hand
			const forms = [
				nested.flatten(),
				mini.flatten(nested),
				nested.andThen((inner) => inner),
			];

			// When: each runs
			const results = forms.map(forkAndCollect);
			const steps = new Set(forms.map(countSteps));

			// Then: the three end the same, in as many steps
			assertEquals(
				results,
				[[ends], [ends], [ends]],
				"each form should end as the nested effects do",
			);

			assertEquals(steps.size, 1, "each form should take the same steps");
		});
	}
});

Deno.test("flatten runs the inner effect after the outer one, when it is run", () => {
	// Given: an effect that logs, and then hands over one that logs
	const order: string[] = [];
	const inner = new Effect<Config, string, string>(() => {
		return Deferred(() => {
			order.push("inner");
			return Ready(miniResult.Ok("done"));
		});
	});
	const outer: Nested = new Effect(() => {
		return Deferred(() => {
			order.push("outer");
			return Ready(miniResult.Ok(inner));
		});
	});

	// When: they are flattened, and then run
	const flat = outer.flatten();
	const whenBuilt = order.length;
	forkAndCollect(flat);

	// Then: they ran in order, and only then
	assertEquals(whenBuilt, 0, "flattening should run nothing");

	assertEquals(
		order,
		["outer", "inner"],
		"the inner effect should run after the one that gave it",
	);
});

Deno.test("a hundred thousand flattened levels run on a constant stack", async (t) => {
	/** How deep each chain nests: far past any engine's native stack. */
	const DEPTH = 100_000;

	const leaf: Effect<Config, number, string> = Success(0);
	const levels: Record<string, (inner: typeof leaf) => typeof leaf> = {
		"in the value": (inner) => Success(inner).flatten(),
		"in the effect": (inner) => inner.map((n) => Success(n)).flatten(),
	};

	for (const [name, wrap] of Object.entries(levels)) {
		await t.step(name, () => {
			// Given: an effect flattened DEPTH times over
			let chain = leaf;
			for (let level = 0; level < DEPTH; level++) chain = wrap(chain);

			// When: it runs on a sync scheduler

			// Then: every level handed over the next
			assertEquals(
				forkAndCollect(chain),
				[Ok(0)],
				"the chain should end as its innermost effect does",
			);
		});
	}
});

Deno.test("a cancel reaches the inner effect of a flattened one", () => {
	// Given: a fiber that waits in the inner effect
	let cleanups = 0;
	const waiting = new Effect<Config, string, string>(() => {
		return Async(() => () => cleanups++);
	});
	const nested: Nested = Success(waiting);
	const runtime = new Runtime<Config>({
		input: CONFIG,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const fiber = fork(runtime, nested.flatten());
	const results: unknown[] = [];
	fiber.join((result) => results.push(result));

	// When: the fiber is cancelled
	fiber.cancel();

	// Then: the inner effect was cleaned up
	assertEquals(cleanups, 1, "the inner effect's cleanup should run once");

	assertEquals(results, [Err(Cancelled())], "the fiber should end cancelled");
});

Deno.test("flatten infers as mini's does, from the two effects together", () => {
	// Given: an outer effect that reads nothing and can't fail
	const nested = Success(readName);

	// When: it is flattened in main and in mini
	const inMain = nested.flatten();
	const inMini = mini.flatten(nested);

	// Then: the input and the error are the inner effect's
	assertType<IsExact<typeof inMain, Effect<Config, string, string>>>(true);
	assertType<IsExact<typeof inMini, mini.Effect<Config, string, string>>>(true);

	// When: the effects fail with unrelated errors, or there is no inner effect
	interface NotFound {
		readonly id: number;
	}
	const unrelated = new Effect<Config, typeof readName, NotFound>(() => {
		return Ready(miniResult.Ok(readName));
	});

	// Then: it doesn't compile
	// @ts-expect-error the two effects must fail with the same error
	unrelated.flatten();
	// @ts-expect-error the two effects must fail with the same error
	mini.flatten(unrelated);
	// @ts-expect-error a string isn't an effect
	readName.flatten();
});

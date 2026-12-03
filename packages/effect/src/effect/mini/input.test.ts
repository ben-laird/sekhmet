/**
 * The operators of an effect's input: `ask` reads it, `mapInput` adapts it,
 * and `provide` gives it outright. Each effect here runs on a synchronous
 * runtime.
 */

import { Err, Ok } from "@sekhmet/enum/result/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Ready } from "@/src/continuation/mini/core.ts";
import { Effect, Failure, Success } from "@/src/effect/mini/effect.ts";
import * as TestSubject from "@/src/effect/mini/input.ts";
import { andThen, inspectException } from "@/src/effect/mini/operations.ts";
import { fork } from "@/src/execution/execution.ts";
import { join } from "@/src/fiber/mini/fiber.ts";
import * as fiberError from "@/src/fiber-error/mini/core.ts";
import { Runtime } from "@/src/runtime/runtime.ts";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { sync } from "@/src/scheduler/schedules.ts";

/** What the tests' effects read. */
interface Config {
	/** The name greetings go to */
	readonly name: string;
	/** Whether greetings are sent */
	readonly mode: "on" | "off";
}

/** The config the tests supply. */
const CONFIG: Config = { name: "Ada", mode: "on" };

/** Runs an effect with an input on a synchronous runtime, collecting how it ends. */
function runWith<I, T, E>({
	effect,
	input,
}: {
	effect: Effect<I, T, E>;
	input: I;
}): fiberError.FiberResult<T, E>[] {
	const runtime = new Runtime({
		input,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const results: fiberError.FiberResult<T, E>[] = [];
	join(fork(runtime, effect), (result) => void results.push(result));
	return results;
}

Deno.test("ask() succeeds with the input of each run", () => {
	// Given: an effect that reads its input
	const readConfig = TestSubject.ask<Config>();

	/** A config other than the first. */
	const OTHER: Config = { name: "Grace", mode: "off" };

	// When: it runs with one config, then another
	const results = [CONFIG, OTHER].flatMap((input) => {
		return runWith({ effect: readConfig, input });
	});

	// Then: each run succeeded with its own input
	assertEquals(
		results,
		[Ok(CONFIG), Ok(OTHER)],
		"ask should succeed with the input it is run with",
	);

	assertType<IsExact<typeof readConfig, Effect<Config, Config, never>>>(true);
});

Deno.test("ask() starts an effect that reads its dependencies", () => {
	// Given: a greeting that reads its name from the input
	const greet = andThen(TestSubject.ask<Config>(), ({ name, mode }) => {
		if (mode === "off") return Failure("greetings are off");
		return Success(`hello, ${name}`);
	});

	// When: it runs with a config
	const results = runWith({ effect: greet, input: CONFIG });

	// Then: it greeted the name the config holds
	assertEquals(
		results,
		[Ok(`hello, ${CONFIG.name}`)],
		"the effect after ask should read the input",
	);
});

Deno.test("ask() then provide() succeeds with what was provided", () => {
	// Given: ask, given its input
	const provided = TestSubject.provide(TestSubject.ask<Config>(), CONFIG);

	// When: it runs on a runtime that holds nothing
	const results = runWith({ effect: provided, input: undefined });

	// Then: it succeeded with the input it was given
	assertEquals(
		results,
		[Ok(CONFIG)],
		"provide then ask should give back the provided input",
	);
});

Deno.test("mapInput() runs the effect with the adapted input", () => {
	// Given: an effect that reads a name, adapted to one that reads a config
	const named = TestSubject.mapInput(
		TestSubject.ask<string>(),
		(config: Config) => {
			return config.name;
		},
	);

	// When: it runs with a config
	const results = runWith({ effect: named, input: CONFIG });

	// Then: the effect read the name
	assertEquals(
		results,
		[Ok(CONFIG.name)],
		"the effect should read what adapt made of the input",
	);

	assertType<IsExact<typeof named, Effect<Config, string, never>>>(true);
});

Deno.test("mapInput() adapts the input on each run, not when built", () => {
	// Given: an adapted effect that counts how often its input is adapted
	let adapted = 0;
	const counted = TestSubject.mapInput(
		TestSubject.ask<number>(),
		() => ++adapted,
	);

	const whenBuilt = adapted;

	// When: it runs twice
	const results = [true, false].flatMap((input) => {
		return runWith({ effect: counted, input });
	});

	// Then: the input was adapted once for each run
	assertEquals(whenBuilt, 0, "building the effect should adapt nothing");

	assertEquals(results, [Ok(1), Ok(2)], "each run should adapt its own input");
});

Deno.test("mapInput() passes failures and exceptions through", () => {
	// Given: a failing and a throwing effect, each adapted
	const boom = new Error("boom");

	/** The typed error the failing effect ends with. */
	const ERROR = "offline";

	const failing = TestSubject.mapInput(Failure(ERROR), () => CONFIG);
	const throwing = TestSubject.mapInput(
		new Effect<Config, never, string>(() => {
			throw boom;
		}),
		() => CONFIG,
	);

	// When: they run
	const results = [failing, throwing].flatMap((effect) => {
		return runWith({ effect, input: undefined });
	});

	// Then: each ends as it would have
	assertEquals(
		results,
		[Err(fiberError.Failed(ERROR)), Err(fiberError.Panicked(boom))],
		"adapting the input should change nothing about how an effect ends",
	);
});

Deno.test("a throw in mapInput()'s adapt is an exception, and the effect doesn't run", () => {
	// Given: an effect that records its runs, behind an adapt that throws
	const boom = new Error("boom");
	let runs = 0;
	const recording = new Effect<number, number, never>((input) => {
		runs++;
		return Ready(Ok(input));
	});
	const seen: unknown[] = [];
	const watched = inspectException(
		TestSubject.mapInput(recording, () => {
			throw boom;
		}),
		(exception) => seen.push(exception),
	);

	// When: it runs
	const results = runWith({ effect: watched, input: undefined });

	// Then: the throw is an exception operators see, and the fiber panics with it
	assertEquals(runs, 0, "the effect should not run without its input");

	assertStrictEquals(seen[0], boom, "operators should see what adapt threw");

	assertEquals(
		results,
		[Err(fiberError.Panicked<never>(boom))],
		"the fiber should panic with what adapt threw",
	);
});

Deno.test("mapInput() obeys the contravariant functor laws", () => {
	// Given: an effect, and two functions that lead from a number to its input
	const effect = TestSubject.ask<string>();
	const double = (n: number) => n + n;
	const show = (n: number) => `#${n}`;

	// When: it is adapted with the identity, and in two steps versus one
	/** The input of the two adapted to a number. */
	const INPUT = 21;

	const identity = TestSubject.mapInput(effect, (input: string) => input);
	const twoSteps = TestSubject.mapInput(
		TestSubject.mapInput(effect, show),
		double,
	);
	const oneStep = TestSubject.mapInput(effect, (n: number) => show(double(n)));

	// Then: the identity changes nothing, and the two agree
	assertEquals(
		runWith({ effect: identity, input: CONFIG.name }),
		runWith({ effect, input: CONFIG.name }),
		"adapting with the identity should leave the result unchanged",
	);

	assertEquals(
		runWith({ effect: twoSteps, input: INPUT }),
		runWith({ effect: oneStep, input: INPUT }),
		"adapting in two steps should equal adapting with their composition",
	);
});

Deno.test("mapInput() rejects an adapt that doesn't make the effect's input", () => {
	// Given: an effect that reads a config
	const effect = TestSubject.ask<Config>();

	// When: adapt makes something else

	// Then: it doesn't compile
	// @ts-expect-error adapt must return a Config
	TestSubject.mapInput(effect, (name: string) => ({ name }));

	// When: adapt makes a Config with an unannotated literal

	// Then: it doesn't compile in mini, which widens the literal to a string
	// @ts-expect-error mini doesn't type adapt's return by the effect's input
	TestSubject.mapInput(effect, (name: string) => ({ name, mode: "on" }));

	// When: the return is annotated, or the effect reads nothing
	const annotated = TestSubject.mapInput(effect, (name: string): Config => {
		return { name, mode: "on" };
	});
	const readsNothing = TestSubject.mapInput(Success(1), (n: number) => n);

	// Then: it compiles
	assertType<IsExact<typeof annotated, Effect<string, Config, never>>>(true);
	assertType<IsExact<typeof readsNothing, Effect<number, number, never>>>(true);
});

Deno.test("mapInput() supplies part of a record, and the caller keeps the rest", () => {
	// Given: an effect that reads a whole config
	const effect = TestSubject.ask<Config>();

	// When: its mode is supplied, and the rest is left to the input
	const switchedOn = TestSubject.mapInput(
		effect,
		(rest: Omit<Config, "mode">): Config => ({ ...rest, mode: CONFIG.mode }),
	);

	// Then: it reads the two together
	assertEquals(
		runWith({ effect: switchedOn, input: { name: CONFIG.name } }),
		[Ok(CONFIG)],
		"the effect should read the rest with the part that was supplied",
	);

	assertType<
		IsExact<typeof switchedOn, Effect<Omit<Config, "mode">, Config, never>>
	>(true);

	// When: what is supplied may be missing
	const maybe: { readonly mode?: Config["mode"] } = {};
	const withMaybe = (rest: Omit<Config, "mode">) => ({ ...rest, ...maybe });

	// Then: it doesn't compile
	// @ts-expect-error the mode may be missing
	TestSubject.mapInput(effect, withMaybe);
});

Deno.test("provide() gives the effect its input, whatever the runtime holds", () => {
	// Given: an effect that reads a config, given one
	const supplied = TestSubject.provide(TestSubject.ask<Config>(), CONFIG);

	// When: it runs on runtimes that hold something else
	const results = [undefined, 0].flatMap((input) => {
		return runWith({ effect: supplied, input });
	});

	// Then: it read the config it was given
	assertEquals(
		results,
		[Ok(CONFIG), Ok(CONFIG)],
		"the effect should read its own input, not the runtime's",
	);

	assertType<IsExact<typeof supplied, Effect<unknown, Config, never>>>(true);
});

Deno.test("provide() is mapInput() with a constant, and the inner one wins", () => {
	// Given: an effect given an input two ways, and one given it twice
	const effect = TestSubject.ask<Config>();

	/** The config given second, which the effect should never read. */
	const OTHER: Config = { name: "Grace", mode: "off" };

	const provided = TestSubject.provide(effect, CONFIG);
	const mapped = TestSubject.mapInput(effect, () => CONFIG);
	const twice = TestSubject.provide(provided, OTHER);

	// When: they run
	const results = [provided, mapped, twice].flatMap((each) => {
		return runWith({ effect: each, input: undefined });
	});

	// Then: each read the first config it was given
	assertEquals(
		results,
		[Ok(CONFIG), Ok(CONFIG), Ok(CONFIG)],
		"the effect should read the input given to it first",
	);
});

Deno.test("provide() types the input by the effect", () => {
	// Given: an effect that reads a config
	const effect = TestSubject.ask<Config>();

	/** The name each literal input holds. */
	const NAME = "Ada";

	/** A mode a config may hold, unannotated: its type is the literal. */
	const MODE = "on";

	// When: the input is a literal
	const supplied = TestSubject.provide(effect, { name: NAME, mode: MODE });

	// Then: it needs no annotation
	assertType<IsExact<typeof supplied, Effect<unknown, Config, never>>>(true);

	// When: the input misses a field, misspells one, or has one too many

	// Then: it doesn't compile
	// @ts-expect-error the mode is missing
	TestSubject.provide(effect, { name: NAME });
	// @ts-expect-error a mode is on or off
	TestSubject.provide(effect, { name: NAME, mode: "open" });
	// @ts-expect-error a config has no host
	TestSubject.provide(effect, { name: NAME, mode: MODE, host: "" });
});

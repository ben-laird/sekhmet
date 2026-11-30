/**
 * How an effect's input flows: `andThen` and `orElse` hand the next step
 * the runtime's input, `and` hands it the previous value and `or` the
 * previous error, and `ctx.fork` gives a child its own input. Type tests
 * pin `Effect<I, T, E>`'s parameters: exact inference, rejection of a
 * mismatched input, value or error (the combinators are exact by design),
 * and variance, including where `Success`/`Failure` (typed
 * `Effect<void, …>`) don't fit today.
 * Exercises `@sekhmet/effect`'s effect, continuation, fiber and runtime.
 */

import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { Fiber, fork } from "@sekhmet/effect/fiber";
import type { FiberResult } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";

/** What the app's effects read from the runtime. */
interface Config {
	/** The name greetings go to */
	readonly name: string;
	/** The greeting used when none is configured */
	readonly fallbackGreeting: string;
}

/** Why a greeting can't be read. */
type MissingGreeting = "no greeting configured";

/** The config every test's runtime holds. */
const CONFIG: Config = { name: "Ada", fallbackGreeting: "Hello" };

/** The error a greeting lookup fails with. */
const MISSING_GREETING: MissingGreeting = "no greeting configured";

/** Runs `effect` on a sync runtime holding `input`, returning its result. */
function runWith<I, T, E>({
	input,
	effect,
}: {
	input: I;
	effect: Effect<I, T, E>;
}): FiberResult<T, E> {
	const runtime = new Runtime<I>({
		input,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	let settled: FiberResult<T, E> | undefined;
	fork(runtime, effect).join((result) => {
		settled = result;
	});
	if (settled === undefined)
		throw new Error("a sync runtime should settle at once");
	return settled;
}

/** An effect that reads a value from its `Config` input. */
function readConfig<T>(read: (config: Config) => T): Effect<Config, T, never> {
	return new Effect((config) => Ready(miniResult.Ok(read(config))));
}

/** A greeting lookup that always fails: no greeting is configured. */
function missingGreeting(): Effect<Config, string, MissingGreeting> {
	return new Effect(() => Ready(miniResult.Err(Failed(MISSING_GREETING))));
}

Deno.test("andThen hands the next step the runtime's input", () => {
	// Given: a step that reads the name, then one that reads the config again
	const greeting = readConfig((config) => config.name).andThen((name) => {
		return readConfig((config) => `${config.fallbackGreeting}, ${name}`);
	});

	// When: it runs with the config as input
	const result = runWith({ input: CONFIG, effect: greeting });

	// Then: both steps saw the config
	assertEquals(
		result,
		miniResult.Ok(`${CONFIG.fallbackGreeting}, ${CONFIG.name}`),
		"andThen's next step should receive the runtime's input",
	);
});

Deno.test("orElse hands the fallback the runtime's input", () => {
	// Given: a failing lookup with a fallback that reads the config
	const greeting = missingGreeting().orElse(() => {
		return readConfig((config) => config.fallbackGreeting);
	});

	// When: it runs with the config as input
	const result = runWith({ input: CONFIG, effect: greeting });

	// Then: the fallback saw the config
	assertEquals(
		result,
		miniResult.Ok(CONFIG.fallbackGreeting),
		"orElse's fallback should receive the runtime's input",
	);
});

Deno.test("and hands the next step the previous value as its input", () => {
	// Given: a step that reads the name, then one whose input is a name
	const shout = new Effect<string, string, never>((name) => {
		return Ready(miniResult.Ok(name.toUpperCase()));
	});
	const shouted = readConfig((config) => config.name).and(shout);

	// When: it runs with the config as input
	const result = runWith({ input: CONFIG, effect: shouted });

	// Then: the second step's input was the first step's value
	assertEquals(
		result,
		miniResult.Ok(CONFIG.name.toUpperCase()),
		"and's next step should receive the previous value as input",
	);
});

Deno.test("or hands the fallback the previous error as its input", () => {
	// Given: a failing lookup, and a fallback whose input is the error
	const explain = new Effect<MissingGreeting, string, never>((reason) => {
		return Ready(miniResult.Ok(`fell back: ${reason}`));
	});
	const greeting = missingGreeting().or(explain);

	// When: it runs with the config as input
	const result = runWith({ input: CONFIG, effect: greeting });

	// Then: the fallback's input was the error
	assertEquals(
		result,
		miniResult.Ok(`fell back: ${MISSING_GREETING}`),
		"or's fallback should receive the previous error as input",
	);
});

Deno.test("ctx.fork gives a child its own input, not the parent's", () => {
	// Given: a child that reads its numeric input
	/** The input the parent hands its child. */
	const CHILD_INPUT = 7;

	const child = new Effect<number, number, never>((input) => {
		return Ready(miniResult.Ok(input * 2));
	});

	// Given: a parent on a config runtime that forks the child and waits on it
	const parent = new Effect<Config, number, never>((_config, ctx) => {
		const fiber = Fiber.fromMini(ctx.fork(child, CHILD_INPUT));
		return Async((resolve) => {
			fiber.join((result) => {
				resolve(Ready(miniResult.Ok(miniResult.unwrap(result))));
			});
		});
	});

	// When: the parent runs with the config as input
	const result = runWith({ input: CONFIG, effect: parent });

	// Then: the child computed from its own input
	assertEquals(
		result,
		miniResult.Ok(CHILD_INPUT * 2),
		"a forked child should run with the input ctx.fork gave it",
	);
});

Deno.test("Effect<I, T, E> infers each parameter exactly through combinators", () => {
	// Given: a config read chained into a fallible step and a recovery
	const chained = readConfig((config) => config.name)
		.andThen((): Effect<Config, number, never> => {
			return readConfig((config) => config.name.length);
		})
		.mapError((): MissingGreeting => MISSING_GREETING);
	// {}
	const recovered = missingGreeting().orElse(() => {
		return readConfig((config) => config.name);
	});
	const length = new Effect<string, number, never>((name) => {
		return Ready(miniResult.Ok(name.length));
	});

	// When: the steps are sequenced with and
	const sequenced = readConfig((config) => config.name).and(length);

	// Then: each keeps the input, and tracks the value and error it ends with
	assertType<IsExact<typeof chained, Effect<Config, number, MissingGreeting>>>(
		true,
	);
	assertType<IsExact<typeof recovered, Effect<Config, string, never>>>(true);
	assertType<IsExact<typeof sequenced, Effect<Config, number, never>>>(true);
});

Deno.test("Effect<I, T, E> rejects a next step that needs a different input", () => {
	// Given: a step that yields a string, and one that needs a number as input
	const name = readConfig((config) => config.name);
	const double = new Effect<number, number, never>((n) => {
		return Ready(miniResult.Ok(n * 2));
	});

	// When: they are sequenced with and

	// Then: and refuses to feed the string into the number step
	// @ts-expect-error and's next step must take the previous value as input
	name.and(double);
});

Deno.test("Effect<I, T, E> is covariant in T and E and contravariant in I", () => {
	// Given: an effect that needs nothing of its input
	const anyInput = new Effect<unknown, "Ada", MissingGreeting>(() => {
		return Ready(miniResult.Ok("Ada"));
	});

	// When: it is used where a config is supplied and a wider value or error expected
	const widened: Effect<Config, string, MissingGreeting | Error> = anyInput;

	// Then: it fits, taking on the wider type
	assertType<
		IsExact<typeof widened, Effect<Config, string, MissingGreeting | Error>>
	>(true);

	// When: one that needs a config is used where nothing is supplied

	// Then: it does not fit
	// @ts-expect-error an Effect<Config, …> needs its config as input
	const _unsupplied: Effect<unknown, string, never> = readConfig(
		(config) => config.name,
	);
});

Deno.test("Success and Failure don't fit an Effect<Config, …> chain (today)", () => {
	// Given: Success and Failure, typed Effect<void, …>
	const ok = Success(CONFIG.name);

	// When: a Success is used where a config is supplied

	// Then: it doesn't fit (#220)
	// @ts-expect-error Success is Effect<void, …>, and Config isn't assignable to void
	const _asConfigEffect: Effect<Config, string, never> = ok;

	// When: a Failure is used there

	// Then: it doesn't fit either (#220)
	// @ts-expect-error Failure is Effect<void, …>, and Config isn't assignable to void
	const _asConfigFailure: Effect<Config, never, MissingGreeting> =
		Failure(MISSING_GREETING);

	// When: a Success is the next step of a config chain

	// Then: it doesn't fit there either (#220)
	// @ts-expect-error andThen's next step must take the receiver's Config input
	readConfig((config) => config.name).andThen(() => Success(CONFIG.name));
});

Deno.test("andThen and and keep the receiver's error type, by design", () => {
	// Given: a step that can't fail, and next steps that can
	const name = readConfig((config) => config.name);
	const shout = new Effect<string, string, MissingGreeting>((text) => {
		return Ready(miniResult.Ok(text.toUpperCase()));
	});

	// When: a fallible step follows it with andThen, or with and

	// Then: each refuses it, instead of widening E to a union
	// @ts-expect-error andThen's next step must fail with the receiver's E (never)
	name.andThen(() => missingGreeting());
	// @ts-expect-error and's next step must fail with the receiver's E (never)
	name.and(shout);

	// When: mapError first gives the receiver the fallible step's error
	const sequenced = name
		.mapError((): MissingGreeting => MISSING_GREETING)
		.and(shout);
	// {}

	// Then: they chain, and the error is exact
	assertType<
		IsExact<typeof sequenced, Effect<Config, string, MissingGreeting>>
	>(true);
});

Deno.test("or and orElse keep the receiver's value type, by design", () => {
	// Given: an effect that can only fail, and a fallback that explains why
	const failing = new Effect<Config, never, MissingGreeting>(() => {
		return Ready(miniResult.Err(Failed(MISSING_GREETING)));
	});
	const explain = new Effect<MissingGreeting, string, never>((reason) => {
		return Ready(miniResult.Ok(reason));
	});

	// When: a fallback that succeeds with a string recovers it

	// Then: each refuses it, instead of widening T to a union
	// @ts-expect-error or's fallback must succeed with the receiver's T (never)
	failing.or(explain);
	// @ts-expect-error orElse's fallback must succeed with the receiver's T (never)
	failing.orElse(() => readConfig((config) => config.fallbackGreeting));

	// When: the receiver is annotated with the fallback's value type
	const annotated: Effect<Config, string, MissingGreeting> = failing;
	const recovered = annotated.or(explain);

	// Then: they chain, and the value is exact
	assertType<IsExact<typeof recovered, Effect<Config, string, never>>>(true);
});

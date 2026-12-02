/**
 * How an effect's input flows: `andThen` and `orElse` hand the next step
 * the runtime's input, `and` hands it the previous value and `or` the
 * previous error, and `ctx.fork` gives a child its own input. Type tests
 * pin `Effect<I, T, E>`'s parameters: exact inference from the receiver and
 * the next step, rejection of a mismatched input, value or error,
 * variance, and `Success`, `Failure` and a joined fiber fitting under any
 * input. Exercises `@sekhmet/effect`'s effect, concurrency, continuation,
 * fiber and runtime.
 */

import { type JoinedEffect, joinEffect } from "@sekhmet/effect/concurrency";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import * as mini from "@sekhmet/effect/effect/mini";
import { Failed } from "@sekhmet/effect/effect-error";
import { Fiber, fork } from "@sekhmet/effect/fiber";
import * as miniFiber from "@sekhmet/effect/fiber/mini";
import * as fiberError from "@sekhmet/effect/fiber-error";
import type * as miniFiberError from "@sekhmet/effect/fiber-error/mini";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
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

/** A lookup's error: nothing has the id. */
class NotFound {
	/** The id looked up */
	readonly id = "a";
}

/** A lookup's error: the caller may not read it. */
class Denied {
	/** Who asked */
	readonly user = "b";
}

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
}): Result<T, fiberError.FiberError<E>> {
	const runtime = new Runtime<I>({
		input,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	let settled: Result<T, fiberError.FiberError<E>> | undefined;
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
		Ok(`${CONFIG.fallbackGreeting}, ${CONFIG.name}`),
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
		Ok(CONFIG.fallbackGreeting),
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
		Ok(CONFIG.name.toUpperCase()),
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
		Ok(`fell back: ${MISSING_GREETING}`),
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
				resolve(Ready(miniResult.Ok(result.unwrap())));
			});
		});
	});

	// When: the parent runs with the config as input
	const result = runWith({ input: CONFIG, effect: parent });

	// Then: the child computed from its own input
	assertEquals(
		result,
		Ok(CHILD_INPUT * 2),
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

Deno.test("Success and Failure fit an Effect<Config, …> chain", () => {
	// Given: a Success and a Failure
	const ok = Success(CONFIG.name);
	const failed = Failure(MISSING_GREETING);

	// When: each is inferred with no annotation

	// Then: it needs nothing of its input, and can end one way only
	assertType<IsExact<typeof ok, Effect<unknown, string, never>>>(true);
	assertType<IsExact<typeof failed, Effect<unknown, never, MissingGreeting>>>(
		true,
	);

	// When: each is used where a config is supplied
	const asConfigEffect: Effect<Config, string, never> = ok;
	const asConfigFailure: Effect<Config, string, MissingGreeting> = failed;

	// Then: it fits
	assertType<IsExact<typeof asConfigEffect, Effect<Config, string, never>>>(
		true,
	);
	assertType<
		IsExact<typeof asConfigFailure, Effect<Config, string, MissingGreeting>>
	>(true);

	// When: each is the next step of a config chain
	const thenOk = readConfig((config) => config.name).andThen((name) => {
		return Success(name.length);
	});
	const thenFailed = readConfig((config) => config.name).andThen((name) => {
		return name === "" ? Failure(MISSING_GREETING) : Success(name);
	});

	// Then: the chain keeps the config as its input
	assertType<IsExact<typeof thenOk, Effect<Config, number, never>>>(true);
	assertType<
		IsExact<typeof thenFailed, Effect<Config, string, MissingGreeting>>
	>(true);

	assertEquals(
		[
			runWith({ input: CONFIG, effect: thenOk }),
			runWith({ input: CONFIG, effect: thenFailed }),
		],
		[Ok(CONFIG.name.length), Ok(CONFIG.name)],
		"each chain should run on the config runtime",
	);
});

Deno.test("Success and Failure take annotations, as Ok and Err do", () => {
	// Given: a Success and a Failure with every type spelled out
	const ok = Success<string, MissingGreeting, Config>(CONFIG.name);
	const failed = Failure<string, MissingGreeting, Config>(MISSING_GREETING);

	// When: their types are read

	// Then: they are exactly what was spelled, and mini's are too
	assertType<IsExact<typeof ok, Effect<Config, string, MissingGreeting>>>(true);
	assertType<IsExact<typeof failed, Effect<Config, string, MissingGreeting>>>(
		true,
	);

	const miniOk = mini.Success<string, MissingGreeting, Config>(CONFIG.name);
	assertType<
		IsExact<typeof miniOk, mini.Effect<Config, string, MissingGreeting>>
	>(true);

	// When: either is given a value or an error of another type

	// Then: it doesn't compile
	// @ts-expect-error a Success of a string isn't an effect of a number
	const _wrongValue: Effect<Config, number, never> = Success(CONFIG.name);
	// @ts-expect-error a Failure with a string isn't one with a number
	const _wrongError: Effect<Config, never, number> = Failure(MISSING_GREETING);
});

Deno.test("a joined fiber fits in a chain under any input, and keeps its own", () => {
	// Given: a fiber that ran with no input, and a step that reads the config
	/** What the fiber succeeds with. */
	const VALUE = 42;

	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const fiber = fork(runtime, Success(VALUE));
	const name = readConfig((config) => config.name);

	// When: it is joined as an effect, with no annotation
	const byMethod = fiber.joinEffect();
	const byFunction = joinEffect(fiber);
	const inMini = miniFiber.joinEffect(fiber);

	// Then: each needs nothing of its input, in main and in mini
	assertType<
		IsExact<
			typeof byMethod,
			Effect<unknown, number, fiberError.FiberError<never>>
		>
	>(true);

	assertType<IsExact<typeof byFunction, typeof byMethod>>(true);

	assertType<IsExact<typeof byMethod, JoinedEffect<number, never>>>(true);

	assertType<
		IsExact<
			typeof inMini,
			mini.Effect<unknown, number, miniFiberError.FiberError<never>>
		>
	>(true);

	// When: each follows the step that reads the config, or comes before it
	const methodAfter = name.andThen(() => byMethod);
	const functionAfter = name.andThen(() => byFunction);
	const miniAfter = mini.andThen(name, () => inMini);
	const recovering = missingGreeting().orElse(() => {
		return fiber.joinEffect().map(String);
	});
	const nameAfter = byMethod.andThen(() => name);
	const besideName = name
		.mapError((error): fiberError.FiberError<never> => error)
		.zip(byMethod);
	// {}

	// Then: each chain needs the config
	assertType<
		IsExact<
			typeof methodAfter,
			Effect<Config, number, fiberError.FiberError<never>>
		>
	>(true);

	assertType<IsExact<typeof functionAfter, typeof methodAfter>>(true);

	assertType<
		IsExact<
			typeof miniAfter,
			mini.Effect<Config, number, miniFiberError.FiberError<never>>
		>
	>(true);

	assertType<
		IsExact<
			typeof nameAfter,
			Effect<Config, string, fiberError.FiberError<never>>
		>
	>(true);

	// When: the chains run on a config runtime
	const joined = [methodAfter, functionAfter, Effect.fromMini(miniAfter)].map(
		(effect) => runWith({ input: CONFIG, effect }).unwrap(),
	);
	const recovered = runWith({ input: CONFIG, effect: recovering });
	const named = runWith({ input: CONFIG, effect: nameAfter });
	const zipped = runWith({ input: CONFIG, effect: besideName });

	// Then: each sees the fiber's value, and the others still see the config
	assertEquals(
		joined,
		[VALUE, VALUE, VALUE],
		"each form should hand its chain the fiber's value",
	);

	assertEquals(
		recovered,
		Ok(String(VALUE)),
		"a joined fiber should recover a chain that reads the config",
	);

	assertEquals(
		named,
		Ok(CONFIG.name),
		"a step after the join should read the config",
	);

	assertEquals(
		zipped,
		Ok<[left: string, right: number]>([CONFIG.name, VALUE]),
		"a joined fiber should run beside a step that reads the config",
	);
});

Deno.test("a joined fiber's effect takes an annotation, as Success and Failure do", () => {
	// Given: a fiber, and an effect that needs a config
	const runtime = new Runtime<Config>({
		input: CONFIG,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const fiber = fork(
		runtime,
		readConfig((config) => config.name),
	);
	const name = readConfig((config) => config.name).mapError(
		(error): fiberError.FiberError<never> => error,
	);

	// When: each form is given the input it is waited for with
	const byMethod = fiber.joinEffect<Config>();
	const byAnnotation: JoinedEffect<string, never, Config> = fiber.joinEffect();
	const inMini = miniFiber.joinEffect<Config, string, never, Config>(fiber);

	// Then: they are exactly what was spelled, whatever the fiber's input was
	assertType<
		IsExact<
			typeof byMethod,
			Effect<Config, string, fiberError.FiberError<never>>
		>
	>(true);

	assertType<IsExact<typeof byAnnotation, typeof byMethod>>(true);

	assertType<
		IsExact<
			typeof inMini,
			mini.Effect<Config, string, miniFiberError.FiberError<never>>
		>
	>(true);

	// When: zip, whose receiver decides the input, is given one that reads it

	// Then: only the annotated one fits
	const zipped = byMethod.zip(name);

	// @ts-expect-error zip's right side must fit under any input, as its left does
	fiber.joinEffect().zip(name);

	assertEquals(
		runWith({ input: CONFIG, effect: zipped }),
		Ok<[left: string, right: string]>([CONFIG.name, CONFIG.name]),
		"an annotated join should zip with a step that reads the config",
	);
});

Deno.test("andThen and and take the error from the step that has it", () => {
	// Given: a step that can't fail, and next steps that can
	const name = readConfig((config) => config.name);
	const explain = new Effect<string, string, MissingGreeting>((text) => {
		return Ready(miniResult.Ok(text.toUpperCase()));
	});

	// When: a fallible step follows it with andThen, with and, or in mini
	const withAndThen = name.andThen(() => missingGreeting());
	const withAnd = name.and(explain);
	const inMini = mini.andThen(name, () => missingGreeting());

	// Then: each takes its error from the step that can fail
	assertType<
		IsExact<typeof withAndThen, Effect<Config, string, MissingGreeting>>
	>(true);
	assertType<IsExact<typeof withAnd, Effect<Config, string, MissingGreeting>>>(
		true,
	);
	assertType<
		IsExact<typeof inMini, mini.Effect<Config, string, MissingGreeting>>
	>(true);

	// When: a step that can't fail follows one that can
	const thenSafe = missingGreeting().andThen(() => name);

	// Then: the receiver's error stays
	assertType<IsExact<typeof thenSafe, Effect<Config, string, MissingGreeting>>>(
		true,
	);

	// When: the chain runs
	const result = runWith({ input: CONFIG, effect: withAndThen });

	// Then: it fails with the fallible step's error
	assertEquals(
		result,
		Err(fiberError.Failed(MISSING_GREETING)),
		"the fallible step's failure should be the chain's",
	);
});

Deno.test("andThen and orElse take the input from the step that reads one", () => {
	// Given: a step that needs nothing of its input, and one that reads config
	const anyInput = new Effect<unknown, string, MissingGreeting>(() => {
		return Ready(miniResult.Err(Failed(MISSING_GREETING)));
	});
	const name = readConfig((config) => config.name);

	// When: the config step follows it, or recovers it
	const followed = anyInput.andThen(() => name);
	const recovered = anyInput.orElse(() => name);

	// Then: each needs the config
	assertType<IsExact<typeof followed, Effect<Config, string, MissingGreeting>>>(
		true,
	);
	assertType<IsExact<typeof recovered, Effect<Config, string, never>>>(true);

	assertEquals(
		runWith({ input: CONFIG, effect: recovered }),
		Ok(CONFIG.name),
		"the recovery should read the config the chain was given",
	);
});

Deno.test("or and orElse take the value from the one that has it", () => {
	// Given: an effect that can only fail, and a fallback that explains why
	const failing = new Effect<Config, never, MissingGreeting>(() => {
		return Ready(miniResult.Err(Failed(MISSING_GREETING)));
	});
	const explain = new Effect<MissingGreeting, string, never>((reason) => {
		return Ready(miniResult.Ok(reason));
	});

	// When: a fallback that succeeds with a string recovers it
	const withOr = failing.or(explain);
	const withOrElse = failing.orElse(() => {
		return readConfig((config) => config.fallbackGreeting);
	});

	// Then: each takes its value from the fallback, and can't fail
	assertType<IsExact<typeof withOr, Effect<Config, string, never>>>(true);
	assertType<IsExact<typeof withOrElse, Effect<Config, string, never>>>(true);

	assertEquals(
		runWith({ input: CONFIG, effect: withOr }),
		Ok(MISSING_GREETING),
		"the fallback's value should be the chain's",
	);

	// When: a Success recovers a Failure
	/** What the Success holds. */
	const RECOVERED = 1;

	const settled = Failure(MISSING_GREETING).orElse(() => Success(RECOVERED));

	// Then: the Success decides the value, and nothing is left to fail
	assertType<IsExact<typeof settled, Effect<unknown, number, never>>>(true);

	assertEquals(
		runWith({ input: undefined, effect: settled }),
		Ok(RECOVERED),
		"the Success should replace the Failure",
	);
});

Deno.test("Effect's combinators reject two unrelated errors, or two unrelated values", () => {
	// Given: steps that fail with errors of two unrelated classes
	const lookUp = new Effect<Config, string, NotFound>(() => {
		return Ready(miniResult.Err(Failed(new NotFound())));
	});
	const guard = new Effect<Config, string, Denied>(() => {
		return Ready(miniResult.Err(Failed(new Denied())));
	});
	const guardName = new Effect<string, string, Denied>(() => {
		return Ready(miniResult.Err(Failed(new Denied())));
	});

	// When: a NotFound step is followed by a Denied one

	// Then: neither form compiles, rather than widening to NotFound | Denied
	// @ts-expect-error andThen's next step must fail with NotFound
	lookUp.andThen(() => guard);
	// @ts-expect-error and's next step must fail with NotFound
	lookUp.and(guardName);

	// When: a string step is given a fallback that succeeds with a number
	const count = new Effect<NotFound, number, never>(() => {
		return Ready(miniResult.Ok(1));
	});

	// Then: neither form compiles, rather than widening to string | number
	// @ts-expect-error or's fallback must succeed with a string
	lookUp.or(count);
	// @ts-expect-error orElse's fallback must succeed with a string
	lookUp.orElse(() => readConfig((config) => config.name.length));
});

Deno.test("Effect's combinators take their one explicit type argument", () => {
	// Given: a lookup that can fail, and steps on the same or a fed input
	const lookUp = missingGreeting();
	const name = readConfig((config) => config.name);
	const shout = new Effect<string, string, never>((text) => {
		return Ready(miniResult.Ok(text.toUpperCase()));
	});
	const explain = new Effect<MissingGreeting, string, never>((reason) => {
		return Ready(miniResult.Ok(reason));
	});

	// When: naming the next value, or the fallback's error
	const withAnd = lookUp.and<string>(shout);
	const withAndThen = lookUp.andThen<string>(() => name);
	const withOr = lookUp.or<never>(explain);
	const withOrElse = lookUp.orElse<never>(() => name);

	// Then: the rest default to the receiver's
	assertType<IsExact<typeof withAnd, Effect<Config, string, MissingGreeting>>>(
		true,
	);
	assertType<
		IsExact<typeof withAndThen, Effect<Config, string, MissingGreeting>>
	>(true);
	assertType<IsExact<typeof withOr, Effect<Config, string, never>>>(true);
	assertType<IsExact<typeof withOrElse, Effect<Config, string, never>>>(true);
});

Deno.test("two string-literal errors join in main as they do in mini", () => {
	// Given: two steps that fail with a literal each
	const second = new Effect<Config, string, "denied">(() => {
		return Ready(miniResult.Err(Failed("denied")));
	});

	// When: sequencing them in mini and in main
	const inMini = mini.andThen(missingGreeting(), () => second);
	const inMain = missingGreeting().andThen(() => second);

	// Then: both forms join the two into a union
	assertType<
		IsExact<
			typeof inMini,
			mini.Effect<Config, string, MissingGreeting | "denied">
		>
	>(true);
	assertType<
		IsExact<typeof inMain, Effect<Config, string, MissingGreeting | "denied">>
	>(true);
});

Deno.test("an effect from a conditional's two arms chains as it does in mini", () => {
	// Given: a Success and a Failure from a helper with no return annotation
	/** What the Success holds. */
	const COUNT = 2;

	const arms = (ok: boolean) => {
		return ok ? Success(COUNT) : Failure(new NotFound());
	};
	const miniArms = (ok: boolean) => {
		return ok ? mini.Success(COUNT) : mini.Failure(new NotFound());
	};
	const show = new Effect<number, string, never>((count) => {
		return Ready(miniResult.Ok(String(count)));
	});
	const idOf = new Effect<NotFound, number, never>((error) => {
		return Ready(miniResult.Ok(error.id.length));
	});

	// When: chaining and recovering either arm
	const doubled = arms(true).andThen((n) => Success(n * 2));
	const shown = arms(true).and(show);
	const recovered = arms(false).orElse((error) => Success(error.id.length));
	const fed = arms(false).or(idOf);

	// Then: the chain takes what each arm supplies
	assertType<IsExact<typeof doubled, Effect<unknown, number, NotFound>>>(true);
	assertType<IsExact<typeof shown, Effect<unknown, string, NotFound>>>(true);
	assertType<IsExact<typeof recovered, Effect<unknown, number, never>>>(true);
	assertType<IsExact<typeof fed, Effect<unknown, number, never>>>(true);

	// Then: mini infers the same
	const miniDoubled = mini.andThen(miniArms(true), (n) => mini.Success(n * 2));
	assertType<
		IsExact<typeof miniDoubled, mini.Effect<unknown, number, NotFound>>
	>(true);

	assertEquals(
		runWith({ input: undefined, effect: doubled }),
		Ok(COUNT * 2),
		"the Success arm should run the next step",
	);

	// When: one arm reads the config
	const named = (ok: boolean) => {
		return ok ? readConfig((config) => config.name) : Failure(new NotFound());
	};
	const length = named(true).andThen((name) => Success(name.length));

	// Then: the chain needs the config
	assertType<IsExact<typeof length, Effect<Config, number, NotFound>>>(true);
});

Deno.test("a union of Effects takes a step once an annotation gives it one type", () => {
	// Given: an effect with one of two values, and one with one of two errors
	const pickValue = ():
		| Effect<Config, string, NotFound>
		| Effect<Config, number, NotFound> => {
		return readConfig((config) => config.name);
	};
	const pickError = ():
		| Effect<Config, string, NotFound>
		| Effect<Config, string, Denied> => {
		return readConfig((config) => config.name);
	};

	// When: chaining the values, and recovering the errors, as they are
	const calls = [
		// @ts-expect-error: andThen's callback would be handed a string or a number
		(): unknown => pickValue().andThen((value) => Success(value)),
		// @ts-expect-error: orElse's callback would be handed a NotFound or a Denied
		(): unknown => pickError().orElse((error) => Failure(error)),
		// @ts-expect-error: andThen's error can't be both NotFound and Denied
		(): unknown => pickError().andThen((value) => Success(value)),
		// @ts-expect-error: orElse's value can't be both a string and a number
		(): unknown => pickValue().orElse(() => Success("Ada")),
	];

	// Then: none compiles, as in mini

	// When: annotating each with one type: a covariant one is enough, since an
	// Effect is covariant in its value and error
	const values: Effect<Config, string | number, NotFound> = pickValue();
	const errors: Effect<Config, string, NotFound | Denied> = pickError();
	const chained = values.andThen((value) => Success(value));
	const recovered = errors.orElse((error) => Failure(error));

	// Then: the callback is handed either
	assertType<
		IsExact<typeof chained, Effect<Config, string | number, NotFound>>
	>(true);
	assertType<
		IsExact<typeof recovered, Effect<Config, string, NotFound | Denied>>
	>(true);

	assertEquals(
		runWith({ input: CONFIG, effect: chained }),
		Ok(CONFIG.name),
		"the annotated chain should run",
	);

	assertEquals(calls.length, 4, "the mismatches should only be written");
});

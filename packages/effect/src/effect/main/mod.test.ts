import * as miniEnum from "@sekhmet/enum/core/mini";
import * as miniResult from "@sekhmet/enum/result/mini";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { fork } from "@/src/fiber/main/mod.ts";
import type { FiberResult } from "@/src/fiber-error/main/mod.ts";
import { Runtime } from "@/src/runtime/runtime.ts";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { sync } from "@/src/scheduler/schedules.ts";
import * as mini from "../mini/mod.ts";
import { Effect, Failure, Success } from "./mod.ts";

function runSync<T, E>(effect: mini.Effect<void, T, E>): FiberResult<T, E> {
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	let outcome: FiberResult<T, E> | undefined;
	fork(runtime, effect).join((result) => {
		outcome = result;
	});
	if (outcome === undefined) {
		throw new Error("Expected the fiber to complete synchronously");
	}
	return outcome;
}

Deno.test("Success() returns a main Effect that chains methods", () => {
	// Given: a main effect built with Success
	/** What the effect succeeds with; map doubles it. */
	const VALUE = 5;

	const effect = Success(VALUE);

	// When: chaining a method and running it
	const result = runSync(effect.map((x) => x * 2));

	// Then: it is a main Effect and yields the mapped value
	assertInstanceOf(effect, Effect, "Success() should build a main Effect");

	assertEquals(
		miniEnum.match(result)({ Ok: (value) => value, Err: () => -1 }),
		VALUE * 2,
		"a chained map should transform the success value",
	);
});

Deno.test("Failure() returns a main Effect that fails with the error", () => {
	// Given: a main effect built with Failure
	/** The effect's typed error. */
	const ERROR = "boom";

	const effect = Failure(ERROR);

	// When: mapping the error and running it
	const result = runSync(effect.mapError((e) => `error: ${e}`));

	// Then: it is a main Effect and fails with the mapped typed error
	assertInstanceOf(effect, Effect, "Failure() should build a main Effect");

	const message = miniEnum.match(result)({
		Ok: () => "unexpected success",
		Err: (fiberError) => {
			return miniEnum.match(fiberError)({
				Failed: (error) => error,
				Cancelled: () => "cancelled",
				Panicked: () => "panicked",
			});
		},
	});

	assertEquals(
		message,
		`error: ${ERROR}`,
		"a chained mapError should transform the typed error",
	);
});

Deno.test("main Effect is an instance of mini Effect", () => {
	// Given: a main effect
	const effect = Success(1);

	// When: checking it against the mini class
	const isMini = effect instanceof mini.Effect;

	// Then: it is one, so mini operations accept it
	assertEquals(
		isMini,
		true,
		"a main Effect should be a mini Effect, so mini operations accept it",
	);
});

Deno.test("Effect methods return main Effects so calls chain", () => {
	// Given: a main effect
	/** What the effect succeeds with. */
	const VALUE = 2;

	/** What the zipped effect succeeds with. */
	const ZIPPED = "z";

	const effect = Success(VALUE);

	// When: chaining several methods
	const chained = effect
		.map((x) => x + 1)
		.inspect(() => {})
		.andThen((x) => Success(x * 2))
		.zip(Success(ZIPPED));
	// {}

	// Then: each step is a main Effect and the chain computes the value
	assertInstanceOf(
		chained,
		Effect,
		"a chain of methods should end in a main Effect",
	);

	assertEquals(
		miniResult.unwrap(runSync(chained)),
		[(VALUE + 1) * 2, ZIPPED],
		"the chain should apply each step in order",
	);
});

Deno.test("Effect.fromMini converts a mini Effect and keeps a main one", () => {
	// Given: a mini effect and a main effect
	/** What both effects succeed with. */
	const VALUE = 3;

	const miniEffect = mini.Success(VALUE);
	const mainEffect = Success(VALUE);

	// When: converting both
	const converted = Effect.fromMini(miniEffect);
	const kept = Effect.fromMini(mainEffect);

	// Then: the mini one becomes main, and the main one comes back unchanged
	assertInstanceOf(
		converted,
		Effect,
		"fromMini should turn a mini Effect into a main one",
	);

	assertStrictEquals(
		kept,
		mainEffect,
		"fromMini should hand a main Effect back unchanged",
	);
});

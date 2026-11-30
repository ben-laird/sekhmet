import * as miniEnum from "@sekhmet/enum/core/mini";
import * as miniResult from "@sekhmet/enum/result/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { Async, Ready } from "@/src/continuation/main/mod.ts";
import { Effect, Success } from "@/src/effect/main/mod.ts";
import type { FiberResult } from "@/src/fiber-error/main/mod.ts";
import type * as miniFiberError from "@/src/fiber-error/mini/mod.ts";
import { Runtime } from "@/src/runtime/runtime.ts";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { sync } from "@/src/scheduler/schedules.ts";
import * as mini from "../mini/mod.ts";
import { Fiber, fork } from "./mod.ts";

function syncRuntime(): Runtime<void> {
	return new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
}

function outcome<T, E>(fiber: Fiber<void, T, E>): FiberResult<T, E> {
	let result: FiberResult<T, E> | undefined;
	fiber.join((value) => {
		result = value;
	});
	if (result === undefined) {
		throw new Error("Expected the fiber to complete synchronously");
	}
	return result;
}

Deno.test("fork returns a main Fiber that is also a mini Fiber", () => {
	// Given: a synchronous runtime and an effect
	/** What the forked effect succeeds with. */
	const VALUE = 3;

	const runtime = syncRuntime();

	// When: forking the effect
	const fiber = fork(runtime, Success(VALUE));

	// Then: the fiber is main and mini, and its join method sees the result
	assertEquals(
		[fiber instanceof Fiber, fiber instanceof mini.Fiber],
		[true, true],
		"fork should hand out a main Fiber that is also a mini Fiber",
	);

	assertEquals(
		miniEnum.match(outcome(fiber))({ Ok: (v) => v, Err: () => -1 }),
		VALUE,
		"the fiber's join method should see the effect's value",
	);
});

Deno.test("Fiber.joinEffect returns a main Effect that chains", async () => {
	// Given: a fiber that completes on a later tick
	/** What the fiber's async work resolves with; the chain multiplies it. */
	const VALUE = 4;

	/** What the chained map multiplies by. */
	const FACTOR = 10;

	const runtime = syncRuntime();
	const fiber = fork(
		runtime,
		new Effect<void, number, never>(() => {
			return Async((resolve) => {
				const timer = setTimeout(() => {
					resolve(Ready(miniResult.Ok(VALUE)));
				}, 0);
				return () => clearTimeout(timer);
			});
		}),
	);

	// When: joining it as an effect and chaining a method
	const joined = fiber.joinEffect().map((n) => n * FACTOR);
	const result = await new Promise<
		FiberResult<number, miniFiberError.FiberError<never>>
	>((resolve) => fork(runtime, joined).join(resolve));

	// Then: the joined effect is a main Effect and carries the value through
	assertInstanceOf(
		joined,
		Effect,
		"joinEffect() should hand out a main Effect",
	);

	assertEquals(
		miniEnum.match(result)({ Ok: (v) => v, Err: () => -1 }),
		VALUE * FACTOR,
		"the joined effect should carry the fiber's value through the chain",
	);
});

Deno.test("Fiber.cancel completes a suspended fiber as cancelled", () => {
	// Given: a fiber suspended on an effect that never resolves
	const runtime = syncRuntime();
	let cleanedUp = false;
	const fiber = fork(
		runtime,
		new Effect<void, number, never>(() => {
			return Async(() => () => {
				cleanedUp = true;
			});
		}),
	);

	// When: cancelling it
	fiber.cancel();

	// Then: the fiber completed as Cancelled
	const kind = miniEnum.match(outcome(fiber))({
		Ok: () => "ok",
		Err: (error) => {
			return miniEnum.match(error)({
				Failed: () => "failed",
				Cancelled: () => "cancelled",
				Panicked: () => "panicked",
			});
		},
	});

	assertEquals(
		kind,
		"cancelled",
		"cancel() should complete a suspended fiber as Cancelled",
	);

	assertEquals(
		cleanedUp,
		true,
		"cancel() should run the suspended work's cleanup",
	);
});

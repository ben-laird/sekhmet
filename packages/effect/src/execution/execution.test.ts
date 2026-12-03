import * as miniEnum from "@sekhmet/enum/core/mini";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { assertEquals } from "@std/assert";
import { stub } from "@std/testing/mock";
import { FakeTime } from "@std/testing/time";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { batched, sync, throttled } from "@/src/scheduler/schedules.ts";
import {
	Async,
	type Continuation,
	Deferred,
	Ready,
} from "../continuation/main/mod.ts";
import * as miniEffect from "../effect/mini/mod.ts";
import * as miniEffectError from "../effect-error/mini/mod.ts";
import * as miniFiber from "../fiber/mini/mod.ts";
import * as miniFiberError from "../fiber-error/mini/mod.ts";
import { Runtime } from "../runtime/runtime.ts";
import { fork } from "./execution.ts";

// --- fork ---

Deno.test("fork creates and runs a fiber", () => {
	// Given: a simple success effect
	/** What the effect succeeds with. */
	const VALUE = 42;

	const effect = miniEffect.Success(VALUE);
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we fork the effect
	const fiber = fork(runtime, effect);

	// Then: the fiber should complete immediately
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						VALUE,
						"a forked fiber should complete with the effect's value",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("async effect suspends and resumes", async () => {
	// Given: an async effect that resolves after a delay
	/** What the async work resolves with. */
	const VALUE = "async result";

	/** How long the async work takes, in ms. */
	const WORK_MS = 10;

	/** How long the test waits, past {@linkcode WORK_MS}, in ms. */
	const WAIT_MS = 20;

	const asyncEffect = new miniEffect.Effect<void, string, never>(() => {
		return Async((resolve) => {
			const timerId = setTimeout(() => {
				resolve(Ready(miniResult.Ok(VALUE)));
			}, WORK_MS);

			// Return cleanup function
			return () => clearTimeout(timerId);
		});
	});

	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we fork the async effect
	const fiber = fork(runtime, asyncEffect);

	// Then: initially the fiber should be suspended
	let { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Suspended: () => {
			/* Expected state */
		},
		Complete: () => {
			throw new Error("Should not complete immediately");
		},
		Queued: () => {
			throw new Error("Should not be queued");
		},
		Running: () => {
			throw new Error("Should not be running");
		},
	});

	// Wait for async operation to complete
	await new Promise((resolve) => setTimeout(resolve, WAIT_MS));

	// Then: after waiting, the fiber should be complete
	({ fiberState } = getStructParams(fiber));

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						VALUE,
						"a resumed fiber should complete with the async work's value",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber should be complete");
		},
		Running: () => {
			throw new Error("Fiber should be complete");
		},
		Suspended: () => {
			throw new Error("Fiber should be complete");
		},
	});
});

// --- fork on a throttled scheduler (#222) ---

/**
 * Fires fake timers one at a time, flushing microtasks before each, until no
 * timer is pending, and returns how many fired.
 */
async function settle(time: FakeTime): Promise<number> {
	let fired = 0;
	while (true) {
		await time.runMicrotasks();
		if (!time.next()) {
			return fired;
		}
		fired++;
	}
}

/** A throttled runtime that runs one fiber step per turn. */
function throttledRuntime({
	turnsPerTick,
}: {
	/** Turns between macrotask yields */
	readonly turnsPerTick: number;
}): Runtime<undefined> {
	return new Runtime({
		input: undefined,
		config: {
			scheduler: new Scheduler({
				schedule: throttled({ turnsPerTick }),
				stepBudget: 1,
			}),
		},
	});
}

/** An effect output that awaits `count` resolved promises, then succeeds. */
function awaitResolved(count: number): miniEffect.EffectOutput<number, never> {
	if (count === 0) {
		return Ready(miniResult.Ok(0));
	}
	return Async((resolve) => {
		Promise.resolve().then(() => resolve(awaitResolved(count - 1)));
	});
}

Deno.test("fork on a throttled scheduler returns before its effect runs, in every burst", async () => {
	// Given: fake timers, and a throttled runtime
	/** Turns between macrotask yields. */
	const TURNS_PER_TICK = 4;

	/** The bursts of forks, each after the one before has finished. */
	const BURSTS = 3;

	/** The forks in each burst. */
	const FORKS_PER_BURST = 3;

	using time = new FakeTime();
	const runtime = throttledRuntime({ turnsPerTick: TURNS_PER_TICK });

	// When: each burst forks its effects, noting how many ran before forking
	// returned, and then settles
	const ranWhileForking: number[] = [];
	for (let burst = 0; burst < BURSTS; burst++) {
		let ran = 0;
		for (let i = 0; i < FORKS_PER_BURST; i++) {
			fork(
				runtime,
				new miniEffect.Effect(() => {
					ran++;
					return Ready(miniResult.Ok(i));
				}),
			);
		}
		ranWhileForking.push(ran);
		await settle(time);
	}

	// Then: no effect ran before its fork returned, whatever ran before it
	assertEquals(
		ranWhileForking,
		Array.from({ length: BURSTS }, () => 0),
		"every burst's forks should return before their effects run",
	);
});

Deno.test("a fiber resuming from awaits on a throttled scheduler yields only every turnsPerTick turns", async () => {
	// Given: fake timers, a throttled runtime, and a fiber that awaits
	// resolved promises, one fiber turn each
	/** Turns between macrotask yields. */
	const TURNS_PER_TICK = 4;

	/** The promises the fiber awaits: with its first turn, two ticks of turns. */
	const AWAITS = 2 * TURNS_PER_TICK - 1;

	using time = new FakeTime();
	const runtime = throttledRuntime({ turnsPerTick: TURNS_PER_TICK });
	const results: unknown[] = [];

	// When: the fiber is forked and every timer and microtask runs
	miniFiber.join(
		fork(runtime, new miniEffect.Effect(() => awaitResolved(AWAITS))),
		(result) => results.push(result),
	);
	const macrotasks = await settle(time);

	// Then: it finished after one macrotask per tick, not one per await
	assertEquals(
		results,
		[miniResult.Ok(0)],
		"the fiber should finish after its awaits",
	);

	assertEquals(
		macrotasks,
		(AWAITS + 1) / TURNS_PER_TICK,
		"a resumed fiber should wait a macrotask every turnsPerTick turns, not every await",
	);
});

Deno.test("a fiber resumed between yields on a throttled scheduler steps before its resolver returns", async () => {
	// Given: fake timers, and a fiber on a throttled runtime suspended on an
	// Async step, past the turn that yields to a macrotask
	/** Turns between macrotask yields. */
	const TURNS_PER_TICK = 4;

	using time = new FakeTime();
	const runtime = throttledRuntime({ turnsPerTick: TURNS_PER_TICK });
	let resolveStep:
		| ((next: miniEffect.EffectOutput<number, never>) => void)
		| undefined;
	// {}
	fork(
		runtime,
		new miniEffect.Effect<undefined, number, never>(() => {
			return Async((resolve) => {
				resolveStep = resolve;
			});
		}),
	);
	await settle(time);

	// When: the Async step resolves with a step that notes it ran
	let stepped = false;
	resolveStep?.(
		Deferred(() => {
			stepped = true;
			return Ready(miniResult.Ok(0));
		}),
	);

	// Then: the fiber's next step ran before the resolver returned, since a
	// resumed turn between yields runs at once
	assertEquals(
		stepped,
		true,
		"a fiber resuming between yields should step before its resolver returns",
	);

	await settle(time);
});

/**
 * An effect output that awaits a resolved promise in a loop until `done()` says
 * to stop or it has awaited `limit` times, then succeeds with the count.
 */
function awaitUntil({
	done,
	limit,
	awaited = 0,
}: {
	readonly done: () => boolean;
	readonly limit: number;
	readonly awaited?: number;
}): miniEffect.EffectOutput<number, never> {
	if (done() || awaited >= limit) {
		return Ready(miniResult.Ok(awaited));
	}
	return Async((resolve) => {
		Promise.resolve().then(() => {
			resolve(awaitUntil({ done, limit, awaited: awaited + 1 }));
		});
	});
}

Deno.test("a fiber awaiting in a loop on a batched scheduler lets a timer fire within a few awaits", async () => {
	// Given: fake timers, a batched runtime, and a timer due at once
	/** Awaits after which the loop gives up, far more than a yield needs. */
	const LIMIT = 1000;

	/** The most awaits a yielding schedule lets the fiber make first. */
	const FEW_AWAITS = 3;

	using time = new FakeTime();
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: batched() }) },
	});
	let timerFired = false;
	setTimeout(() => {
		timerFired = true;
	}, 0);

	// When: a fiber awaits resolved promises until the timer has fired
	const awaits: number[] = [];
	miniFiber.join(
		fork(
			runtime,
			new miniEffect.Effect(() => {
				return awaitUntil({ done: () => timerFired, limit: LIMIT });
			}),
		),
		(result) => awaits.push(miniResult.unwrapOr(result, LIMIT)),
	);
	await settle(time);

	// Then: the timer fired after a few awaits, since a resumed light turn
	// backs off to a macrotask
	assertEquals(
		{ timerFired, withinFewAwaits: (awaits[0] ?? LIMIT) <= FEW_AWAITS },
		{ timerFired: true, withinFewAwaits: true },
		"a fiber awaiting in a loop should let a timer fire within a few awaits",
	);
});

// --- cancel ---

Deno.test("cancel does nothing on an already-complete fiber", () => {
	// Given: a simple effect that runs to completion
	const effect = miniEffect.Success(42);
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we fork (which completes immediately) then cancel
	const fiber = fork(runtime, effect);
	miniFiber.cancel(fiber);

	// Then: the fiber remains complete
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: () => {
			/* Expected - already complete */
		},
		Queued: () => {
			throw new Error("Fiber should not be queued");
		},
		Running: () => {
			throw new Error("Fiber should not be running");
		},
		Suspended: () => {
			throw new Error("Fiber should not be suspended");
		},
	});
});

Deno.test("cancel calls cleanup function for suspended fiber", async () => {
	// Given: an async effect with a cleanup function
	/** How long the async work would take, in ms. */
	const WORK_MS = 100;

	/** How long the test waits, past {@linkcode WORK_MS}, in ms. */
	const WAIT_MS = 150;

	let cleanupCalled = false;
	const asyncEffect = new miniEffect.Effect<void, string, never>(() => {
		return Async((resolve) => {
			const timerId = setTimeout(() => {
				resolve(Ready(miniResult.Ok("done")));
			}, WORK_MS);

			// Return cleanup function
			return () => {
				clearTimeout(timerId);
				cleanupCalled = true;
			};
		});
	});

	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we fork (suspends on async) then cancel
	const fiber = fork(runtime, asyncEffect);

	let { fiberState } = getStructParams(fiber);
	miniEnum.match(fiberState)({
		Suspended: () => {
			/* Expected */
		},
		Complete: () => {
			throw new Error("Should not be complete yet");
		},
		Queued: () => {
			throw new Error("Should not be queued");
		},
		Running: () => {
			throw new Error("Should not be running");
		},
	});

	miniFiber.cancel(fiber);

	// Then: the fiber should be cancelled and cleanup called
	({ fiberState } = getStructParams(fiber));

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: () => {
					throw new Error("Expected Err(Cancelled), got Ok");
				},
				Err: (fiberError) => {
					return miniEnum.match(fiberError)({
						Cancelled: () => {
							assertEquals(
								cleanupCalled,
								true,
								"cancelling a suspended fiber should call its cleanup",
							);
						},
						Failed: () => {
							throw new Error("Expected Cancelled, got Failed");
						},
						Panicked: () => {
							throw new Error("Expected Cancelled, got Panicked");
						},
					});
				},
			});
		},
		Queued: () => {
			throw new Error("Should be cancelled");
		},
		Running: () => {
			throw new Error("Should be cancelled");
		},
		Suspended: () => {
			throw new Error("Should be cancelled");
		},
	});

	// Wait to ensure the timeout was actually cleared
	await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
});

// --- runtime input ---

Deno.test("runtime provides input to effects", () => {
	// Given: an effect that uses its input
	/** The runtime's input; the effect doubles it. */
	const INPUT = 21;

	const effect = new miniEffect.Effect<number, number, never>((input) => {
		return Ready(miniResult.Ok(input * 2));
	});
	const runtime = new Runtime({
		input: INPUT,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we fork the effect
	const fiber = fork(runtime, effect);

	// Then: the effect should receive and use the input
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						INPUT * 2,
						"the effect should receive the runtime's input",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

// --- Effect constructors ---

Deno.test("Success creates an effect that completes with Ok", () => {
	// Given: a success effect with value 42
	/** What the effect succeeds with. */
	const VALUE = 42;

	const effect = miniEffect.Success(VALUE);
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we fork the effect
	const fiber = fork(runtime, effect);

	// Then: the fiber should complete with Ok(42)
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						VALUE,
						"a Success effect should complete with its value",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("Failure creates an effect that completes with Err", () => {
	// Given: a failure effect with error "not found"
	/** The effect's typed error. */
	const ERROR = "not found";

	const effect = miniEffect.Failure(ERROR);
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we fork the effect
	const fiber = fork(runtime, effect);

	// Then: the fiber should complete with Err("not found")
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: () => {
					throw new Error("Expected Err, got Ok");
				},
				Err: (fiberError) => {
					return miniEnum.match(fiberError)({
						Failed: (error) => {
							assertEquals(
								error,
								ERROR,
								"a Failure effect should fail with its error",
							);
						},
						Cancelled: () => {
							throw new Error("Expected Failed, got Cancelled");
						},
						Panicked: () => {
							throw new Error("Expected Failed, got Panicked");
						},
					});
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("Effect can be constructed with custom logic", () => {
	// Given: a custom effect that parses a number from a string
	/** A numeric string the effect parses. */
	const INPUT = "123";

	const parseEffect = new miniEffect.Effect<string, number, string>((input) => {
		const num = Number(input);
		if (Number.isNaN(num)) {
			return Ready(miniResult.Err(miniEffectError.Failed("not a number")));
		}
		return Ready(miniResult.Ok(num));
	});
	const runtime = new Runtime({
		input: INPUT,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we fork the effect with valid input
	const fiber = fork(runtime, parseEffect);

	// Then: the fiber should complete with parsed number
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						Number(INPUT),
						"a custom effect should complete with what its logic computes",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

// --- Effect operations ---

Deno.test("map transforms success value", () => {
	// Given: a success effect with value 10
	/** What the effect succeeds with; map doubles it. */
	const VALUE = 10;

	const effect = miniEffect.Success(VALUE);
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we map the value to double it
	const mapped = miniEffect.map(effect, (x) => x * 2);

	// Then: the fiber should complete with value 20
	const fiber = fork(runtime, mapped);
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						VALUE * 2,
						"map should transform the success value",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("map preserves errors", () => {
	// Given: a failure effect
	/** The effect's typed error. */
	const ERROR = "error";

	const effect = miniEffect.Failure(ERROR);
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we map the value
	const mapped = miniEffect.map(effect, (x) => x * 2);

	// Then: the fiber should complete with the original error
	const fiber = fork(runtime, mapped);
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: () => {
					throw new Error("Expected Err, got Ok");
				},
				Err: (fiberError) => {
					return miniEnum.match(fiberError)({
						Failed: (error) => {
							assertEquals(
								error,
								ERROR,
								"map should pass a typed failure through unchanged",
							);
						},
						Cancelled: () => {
							throw new Error("Expected Failed, got Cancelled");
						},
						Panicked: () => {
							throw new Error("Expected Failed, got Panicked");
						},
					});
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("mapError transforms error value", () => {
	// Given: a failure effect with string error
	/** The effect's typed error; mapError maps it to its length. */
	const ERROR = "error";

	const effect = miniEffect.Failure(ERROR);
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we map the error to its length
	const mapped = miniEffect.mapError(effect, (err: string) => err.length);

	// Then: the fiber should complete with error length
	const fiber = fork(runtime, mapped);
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: () => {
					throw new Error("Expected Err, got Ok");
				},
				Err: (fiberError) => {
					return miniEnum.match(fiberError)({
						Failed: (error) => {
							assertEquals(
								error,
								ERROR.length,
								"mapError should transform the typed error",
							);
						},
						Cancelled: () => {
							throw new Error("Expected Failed, got Cancelled");
						},
						Panicked: () => {
							throw new Error("Expected Failed, got Panicked");
						},
					});
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("mapError preserves success", () => {
	// Given: a success effect
	/** What the effect succeeds with. */
	const VALUE = 10;

	const effect = miniEffect.Success(VALUE);
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we map the error
	const mapped = miniEffect.mapError(effect, (err) => err);

	// Then: the fiber should complete with the original success value
	const fiber = fork(runtime, mapped);
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						VALUE,
						"mapError should pass a success through unchanged",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("and sequences two effects", () => {
	// Given: two effects that take specific inputs
	/** A numeric string the first effect parses; the second doubles it. */
	const INPUT = "42";

	const parseNumber = new miniEffect.Effect<string, number, string>((input) => {
		const num = Number(input);
		if (Number.isNaN(num)) {
			return Ready(miniResult.Err(miniEffectError.Failed("not a number")));
		}
		return Ready(miniResult.Ok(num));
	});

	const doubleIt = new miniEffect.Effect<number, number, never>((input) => {
		return Ready(miniResult.Ok(input * 2));
	});

	const runtime = new Runtime({
		input: INPUT,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we chain them with 'and'
	const combined = miniEffect.and(parseNumber, doubleIt);

	// Then: the fiber should parse "42" and double it to 84
	const fiber = fork(runtime, combined);
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						Number(INPUT) * 2,
						"and should run the second effect with the first's value as its input",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("andThen chains effects with computed next step", () => {
	// Given: an initial success effect and a chained effect
	/** What the initial effect succeeds with. */
	const VALUE = 5;

	/** What map adds before andThen doubles. */
	const ADDEND = 3;

	const initial = miniEffect.Success(VALUE);
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we chain multiple operations
	const chained = miniEffect.andThen(
		miniEffect.map(initial, (x) => x + ADDEND),
		(value) => miniEffect.Success(value * 2),
	);

	// Then: the fiber should complete with (5 + 3) * 2 = 16
	const fiber = fork(runtime, chained);
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						(VALUE + ADDEND) * 2,
						"andThen should run the effect computed from the mapped value",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("or provides fallback on error", () => {
	// Given: a failure effect and a fallback
	/** The effect's typed error; the fallback succeeds with its length. */
	const ERROR = "not found";

	const effect = miniEffect.Failure(ERROR);
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we provide a fallback using 'or'
	const withFallback = miniEffect.or(
		effect,
		new miniEffect.Effect<string, number, never>((errorMsg) => {
			return Ready(miniResult.Ok(errorMsg.length));
		}),
	);

	// Then: the fiber should complete with the fallback value
	const fiber = fork(runtime, withFallback);
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						ERROR.length,
						"or should run the fallback with the error as its input",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("orElse provides computed fallback on error", () => {
	// Given: a failure effect with error "not found"
	/** What the computed fallback succeeds with. */
	const FALLBACK = 0;

	const effect = miniEffect.Failure("not found");
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we map the error to a number and provide fallback
	const handled = miniEffect.orElse(
		miniEffect.mapError(effect, (err: string) => err.length),
		(_errorLength) => miniEffect.Success(FALLBACK),
	);

	// Then: the fiber should complete with success value 0 (fallback)
	const fiber = fork(runtime, handled);
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						FALLBACK,
						"orElse should succeed with the fallback computed from the error",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("deeply nested map operations", () => {
	// Given: an effect with many mapped steps
	/** How many maps to nest, each adding one. */
	const DEPTH = 100;

	let effect = miniEffect.Success(1);
	for (let i = 0; i < DEPTH; i++) {
		effect = miniEffect.map(effect, (x) => x + 1);
	}

	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});

	// When: we run the deeply nested effect
	const fiber = fork(runtime, effect);

	// Then: it should complete with the correct value despite deep nesting
	const { fiberState } = getStructParams(fiber);

	miniEnum.match(fiberState)({
		Complete: (result) => {
			miniEnum.match(result)({
				Ok: (value) => {
					assertEquals(
						value,
						1 + DEPTH,
						"every nested map should apply, despite the depth",
					);
				},
				Err: () => {
					throw new Error("Expected Ok, got Err");
				},
			});
		},
		Queued: () => {
			throw new Error("Fiber still queued");
		},
		Running: () => {
			throw new Error("Fiber still running");
		},
		Suspended: () => {
			throw new Error("Fiber suspended");
		},
	});
});

Deno.test("a finalizer that cancels its completing fiber does not change the result", () => {
	// Given: a suspended fiber whose first joiner cancels it on completion
	/** What the fiber completes with. */
	const VALUE = 1;

	let resume:
		| ((c: Continuation<miniEffect.EffectResult<number, never>>) => void)
		| undefined;
	// {}
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const fiber = fork(
		runtime,
		new miniEffect.Effect<void, number, never>(() => {
			return Async((resolve) => {
				resume = resolve;
			});
		}),
	);
	miniFiber.join(fiber, () => miniFiber.cancel(fiber));
	const seen: miniFiberError.FiberResult<number, never>[] = [];
	miniFiber.join(fiber, (result) => seen.push(result));

	// When: the fiber completes successfully
	resume?.(Ready(miniResult.Ok(VALUE)));

	// Then: joiners see only the success, and it remains the final result
	assertEquals(
		seen,
		[miniResult.Ok(VALUE)],
		"joiners should see only the success, not the late cancellation",
	);

	const late: miniFiberError.FiberResult<number, never>[] = [];
	miniFiber.join(fiber, (result) => late.push(result));

	assertEquals(
		late,
		[miniResult.Ok(VALUE)],
		"a later joiner should see the success as the final result",
	);
});

Deno.test("completion isolates throwing finalizers and logs each throw", () => {
	// Given: a fiber with two throwing joiners around a healthy one
	/** What the fiber completes with. */
	const VALUE = 1;

	using errorLog = stub(console, "error");
	let resume:
		| ((c: Continuation<miniEffect.EffectResult<number, never>>) => void)
		| undefined;
	// {}
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const fiber = fork(
		runtime,
		new miniEffect.Effect<void, number, never>(() => {
			return Async((resolve) => {
				resume = resolve;
			});
		}),
	);
	const first = new Error("first finalizer failed");
	const second = new Error("second finalizer failed");
	const seen: string[] = [];
	miniFiber.join(fiber, () => {
		seen.push("first");
		throw first;
	});
	miniFiber.join(fiber, (result) => {
		const value = miniEnum.match(result)({ Ok: (v) => v, Err: () => -1 });
		seen.push(`healthy:${value}`);
	});
	miniFiber.join(fiber, () => {
		seen.push("second");
		throw second;
	});

	// When: the fiber completes
	resume?.(Ready(miniResult.Ok(VALUE)));

	// Then: every joiner ran in order and each throw was logged
	assertEquals(
		seen,
		["first", `healthy:${VALUE}`, "second"],
		"every joiner should run, in order, despite the throwing ones",
	);

	assertEquals(
		errorLog.calls.map((call) => call.args.at(-1)),
		[first, second],
		"each finalizer's throw should be logged once, in order",
	);
});

Deno.test("an async step that resolves synchronously completes the fiber", () => {
	// Given: an Async step that resolves before returning
	/** What the async step resolves with. */
	const VALUE = 7;

	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const effect = new miniEffect.Effect<void, number, never>(() => {
		return Async((resolve) => {
			resolve(Ready(miniResult.Ok(VALUE)));
		});
	});

	// When: running it
	const seen: miniFiberError.FiberResult<number, never>[] = [];
	miniFiber.join(fork(runtime, effect), (result) => seen.push(result));

	// Then: the fiber completes with the resolved value
	assertEquals(
		seen,
		[miniResult.Ok(VALUE)],
		"an async step resolved during setup should complete the fiber",
	);
});

Deno.test("an async step's resolver is one-shot", () => {
	// Given: a fiber that resumes from a first async step into a second one
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	let first:
		| ((c: Continuation<miniEffect.EffectResult<string, never>>) => void)
		| undefined;
	// {}
	const effect = new miniEffect.Effect<void, string, never>(() => {
		return Async((resolve) => {
			first = resolve;
		});
	});
	const fiber = fork(runtime, effect);
	const seen: miniFiberError.FiberResult<string, never>[] = [];
	miniFiber.join(fiber, (result) => seen.push(result));
	first?.(Deferred(() => Async(() => {})));

	// When: the first step's resolver is called again
	first?.(Ready(miniResult.Ok("stale")));

	// Then: the stale resolution is ignored and the fiber stays suspended
	assertEquals(
		seen,
		[],
		"a second call to a used resolver should not complete the fiber",
	);

	miniEnum.match(getStructParams(fiber).fiberState)({
		Suspended: () => {},
		Queued: () => {
			throw new Error("Expected Suspended, got Queued");
		},
		Running: () => {
			throw new Error("Expected Suspended, got Running");
		},
		Complete: () => {
			throw new Error("Expected Suspended, got Complete");
		},
	});
});

// --- a fiber cancelled while it is stepping stays cancelled ---

/**
 * Forks an effect built from its own fiber, on a parked scheduler, and runs
 * it to quiescence. Joiners record every notification.
 */
function forkSelfAware<T>(
	build: (
		self: () => miniFiber.Fiber<void, T, never>,
	) => miniEffect.Effect<void, T, never>,
): {
	fiber: miniFiber.Fiber<void, T, never>;
	seen: miniFiberError.FiberResult<T, never>[];
} {
	const turns: (() => void)[] = [];
	const runtime = new Runtime<void>({
		input: undefined,
		config: {
			scheduler: new Scheduler({
				schedule: (runStep) => {
					turns.push(runStep);
				},
			}),
		},
	});
	const ref: { fiber: miniFiber.Fiber<void, T, never> | undefined } = {
		fiber: undefined,
	};
	const self = (): miniFiber.Fiber<void, T, never> => {
		if (ref.fiber === undefined) throw new Error("fiber not forked yet");
		return ref.fiber;
	};
	const forked = fork(runtime, build(self));
	ref.fiber = forked;
	const seen: miniFiberError.FiberResult<T, never>[] = [];
	miniFiber.join(forked, (result) => seen.push(result));
	for (let turn = turns.shift(); turn; turn = turns.shift()) turn();
	return { fiber: forked, seen };
}

Deno.test("a fiber cancelled while stepping is not overwritten by the step", async (t) => {
	await t.step("Queued: cancelled while the effect starts", () => {
		// Given: an effect that cancels its own fiber, then returns a success

		// When: running it
		const { fiber, seen } = forkSelfAware((self) => {
			return new miniEffect.Effect(() => {
				miniFiber.cancel(self());
				return Ready(miniResult.Ok(1));
			});
		});

		// Then: joiners saw only the cancellation, and it is the final result
		assertEquals(
			seen,
			[miniResult.Err(miniFiberError.Cancelled<never>())],
			"joiners should see only the cancellation",
		);

		assertEquals(
			getStructParams(getStructParams(fiber).fiberState).variant,
			["Complete", miniResult.Err(miniFiberError.Cancelled<never>())],
			"the cancellation should stay the fiber's final result",
		);
	});

	await t.step("Deferred: cancelled inside a deferred step", () => {
		// Given: a deferred step that cancels its own fiber, then returns a success

		// When: running it
		const { seen } = forkSelfAware((self) => {
			return new miniEffect.Effect(() => {
				return Deferred(() => {
					miniFiber.cancel(self());
					return Ready(miniResult.Ok(1));
				});
			});
		});

		// Then: joiners saw only the cancellation
		assertEquals(
			seen,
			[miniResult.Err(miniFiberError.Cancelled<never>())],
			"joiners should see only the cancellation, not the deferred step's success",
		);
	});

	await t.step("Async: cancelled then resolved during setup", () => {
		// Given: an async setup that cancels its own fiber, then resolves

		// When: running it
		const { seen } = forkSelfAware((self) => {
			return new miniEffect.Effect(() => {
				return Async((resolve) => {
					miniFiber.cancel(self());
					resolve(Ready(miniResult.Ok(1)));
				});
			});
		});

		// Then: joiners saw only the cancellation
		assertEquals(
			seen,
			[miniResult.Err(miniFiberError.Cancelled<never>())],
			"joiners should see only the cancellation, not the later resolution",
		);
	});

	await t.step("Async: cancelled during setup releases the async work", () => {
		// Given: an async setup that cancels its own fiber and returns a cleanup
		let cleanups = 0;

		// When: running it
		const { fiber, seen } = forkSelfAware((self) => {
			return new miniEffect.Effect(() => {
				return Async(() => {
					miniFiber.cancel(self());
					return () => {
						cleanups++;
					};
				});
			});
		});

		// Then: it stays cancelled, and the cleanup ran since cancel could not
		assertEquals(
			seen,
			[miniResult.Err(miniFiberError.Cancelled<never>())],
			"joiners should see only the cancellation",
		);

		assertEquals(
			getStructParams(getStructParams(fiber).fiberState).variant,
			["Complete", miniResult.Err(miniFiberError.Cancelled<never>())],
			"the cancellation should stay the fiber's final result",
		);

		assertEquals(
			cleanups,
			1,
			"the async work's cleanup should run once, since cancel ran before it existed",
		);
	});
});

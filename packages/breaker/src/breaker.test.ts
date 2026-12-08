/**
 * How a `Breaker` guards calls to a dependency. `breaker.guard({ recovery,
 * whenOpen })` wraps a recovery, the call to the dependency. Each call the
 * breaker lets through runs the recovery, and the guard reports its outcome
 * to the breaker: `Ok` counts as a success, `Err` or `Panicked` as a
 * failure. Closed, it lets every call through and opens once the trip rule
 * says the failures in a row are too many. Open, it turns calls away without
 * running them until the probe rule allows one trial, and half open it lets
 * only that trial through, whose result closes or reopens it. The guard
 * answers each turned-away call with `whenOpen`, the open-state policy:
 * `FailedOpen(standIn)` settles it `Ok(standIn)`, and `FailedClosed(details)`
 * (as `failClosed` does) settles it `Err(Blocked(details))`. Each move the
 * breaker makes is one transition of its machine, counted by
 * `generation()`; a turned-away call makes none.
 */

import * as enumMini from "@sekhmet/enum/core/mini";
import { FailedOpen, FailureMode } from "@sekhmet/enum/failure-mode";
import * as result from "@sekhmet/enum/result";
import { Issue } from "@sekhmet/issue/issue";
import {
	definePanicRuntime,
	isPanicHookFailure,
	Panic,
	type PanicRuntime,
} from "@sekhmet/panic";
import { Ok, Outcome, Panicked } from "@sekhmet/panic/outcome";
import { resolved, Vow, vowWithResolver } from "@sekhmet/vow";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	Breaker,
	Closed,
	consecutiveFailures,
	cooldown,
	failClosed,
	type GuardError,
	HalfOpen,
	Open,
	type Turnaway,
} from "@/mod.ts";
import { fail, Recovery, succeed } from "@/src/recovery/main/mod.ts";

/** What a guarded call settles with, as the tests read it. */
type Guarded<R, E, C> = Outcome<result.Result<R, GuardError<E, C>>>;

/** A call to the dependency that always fails with a timeout. */
const timingOut = fail<string, string>("timeout");

/** A call to the dependency that always answers. */
const answering = succeed<string, string>("pong");

/**
 * A breaker on a fake clock that reads `start` until `advance` moves it,
 * opening after `threshold` failures in a row and cooling down for
 * `cooldownMs` before it lets a trial through.
 */
function breakerOnFakeClock({
	start,
	threshold,
	cooldownMs,
}: {
	readonly start: number;
	readonly threshold: number;
	readonly cooldownMs: number;
}): {
	readonly breaker: Breaker;
	readonly advance: (ms: number) => void;
} {
	let now = start;
	const breaker = new Breaker({
		clock: () => now,
		panics: definePanicRuntime(),
		trips: consecutiveFailures(threshold),
		probes: cooldown(cooldownMs),
	});
	return {
		breaker,
		advance: (ms) => {
			now += ms;
		},
	};
}

/** Fails `times` guarded calls one after another, each timing out. */
async function failCalls({
	breaker,
	times,
}: {
	readonly breaker: Breaker;
	readonly times: number;
}): Promise<void> {
	const failing = breaker.guard({ recovery: timingOut, whenOpen: failClosed });
	for (let failures = 0; failures < times; failures++) {
		await failing.run("ping").wait();
	}
}

/**
 * A call to the dependency that stays in flight until the test settles it,
 * to hold a call between the breaker letting it through and its result.
 */
function callHeldInFlight<R, E>(): {
	readonly recovery: Recovery<string, R, E>;
	readonly settle: (outcome: Outcome<result.Result<R, E>>) => void;
} {
	let settle = (_: Outcome<result.Result<R, E>>): void => {};
	const recovery = new Recovery<string, R, E>(() => {
		const { vow, resolve } = vowWithResolver<Outcome<result.Result<R, E>>>();
		settle = resolve;
		return vow;
	});
	return { recovery, settle: (outcome) => settle(outcome) };
}

/** The turnaway a guard blocked a call with, once it is sure it did. */
function turnawayOf<R, E>(outcome: Guarded<R, E, Turnaway>): Turnaway {
	assert(outcome.unwrap().isErr(), "a blocked call should settle Err");
	const error = outcome.unwrap().unwrapErr();

	assert(error.isBlocked(), "the guard error should be Blocked");
	return error.unwrapBlocked();
}

/** The value a guarded call settled with before `run` returned. */
function settledAtOnce<T>(running: Vow<T>): T {
	const settled = running.value();

	assert(settled.isSome(), "a sync guard should settle at once");
	return settled.unwrap();
}

/** A panic runtime whose hook records each payload it reports. */
function recordingPanics(): {
	readonly panics: PanicRuntime;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => {
		reported.push(payload);
	});
	return { panics, reported };
}

/**
 * A panic runtime whose hook records each payload, and throws while it
 * reports the first one: a double fault.
 */
function panicsWhoseFirstReportFails(): {
	readonly panics: PanicRuntime;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => {
		reported.push(payload);
		if (reported.length === 1) throw new Error("reporter offline");
	});
	return { panics, reported };
}

/**
 * A fake clock that reads `start` until `advance` moves it, and throws
 * `error` on its `failingRead`th read; `reads` counts every read.
 */
function clockFailingOnRead({
	start,
	failingRead,
	error,
}: {
	readonly start: number;
	readonly failingRead: number;
	readonly error: Error;
}): {
	readonly clock: () => number;
	readonly advance: (ms: number) => void;
	readonly reads: () => number;
} {
	let now = start;
	let reads = 0;
	return {
		clock: () => {
			reads += 1;
			if (reads === failingRead) throw error;
			return now;
		},
		advance: (ms) => {
			now += ms;
		},
		reads: () => reads,
	};
}

/**
 * An open-state policy that throws a fresh error each time it is asked,
 * and the errors it threw, in order.
 */
function throwingPolicy(): {
	readonly whenOpen: () => never;
	readonly thrown: Error[];
} {
	const thrown: Error[] = [];
	return {
		whenOpen: () => {
			const error = new Panic({
				message: `cache offline ${thrown.length}`,
				cause: null,
			});
			thrown.push(error);
			throw error;
		},
		thrown,
	};
}

/**
 * A breaker opened by one failure, on a clock stopped at 0, and a guard of
 * `answering` with `whenOpen`. Once `arm`ed, its probe rule makes one
 * guarded call of its own (`inner`) and refuses the trial, so that call is
 * turned away later, from inside the machine's queue.
 */
async function openBreakerWithReentrantProbe({
	panics,
	whenOpen,
}: {
	readonly panics: PanicRuntime;
	readonly whenOpen: () => never;
}): Promise<{
	readonly breaker: Breaker;
	readonly guarded: Recovery<string, string, GuardError<string, never>>;
	readonly arm: (armed: boolean) => void;
	readonly inner: () => Vow<Guarded<string, string, never>> | undefined;
}> {
	let armed = false;
	let inner: Vow<Guarded<string, string, never>> | undefined;
	const breaker: Breaker = new Breaker({
		clock: () => 0,
		panics,
		trips: consecutiveFailures(1),
		probes: () => {
			if (armed && inner === undefined) inner = guarded.run("inner");
			return false;
		},
	});
	const guarded = breaker.guard({ recovery: answering, whenOpen });
	await failCalls({ breaker, times: 1 });
	return {
		breaker,
		guarded,
		arm: (next) => {
			armed = next;
		},
		inner: () => inner,
	};
}

Deno.test("Closed counts failures in a row and opens on the trip rule", async (t) => {
	/** The fake clock's time throughout: the breaker opens at it. */
	const START_MS = 1_000;

	/** How many failures in a row trip the breaker. */
	const THRESHOLD = 3;

	// Given: a closed breaker that trips on three failures in a row
	const { breaker } = breakerOnFakeClock({
		start: START_MS,
		threshold: THRESHOLD,
		cooldownMs: 500,
	});

	// Given: a guarded call that times out, and one that answers
	const failing = breaker.guard({ recovery: timingOut, whenOpen: failClosed });
	const healthy = breaker.guard({ recovery: answering, whenOpen: failClosed });

	// When: the call fails twice, one short of tripping
	await failing.run("ping").wait();
	await failing.run("ping").wait();

	// Then: the breaker stays closed, counting both failures
	await t.step("failures are counted", () => {
		assertEquals(
			breaker.state(),
			Closed({ failures: THRESHOLD - 1, era: 0 }),
			"each failure while closed should add to the count",
		);
	});

	// When: the healthy call succeeds
	await healthy.run("ping").wait();

	// Then: the count starts over, since failures must come in a row
	await t.step("a success resets it", () => {
		assertEquals(
			breaker.state(),
			Closed({ failures: 0, era: 0 }),
			"a success while closed should reset the count",
		);
	});

	// When: it fails three times in a row
	await failCalls({ breaker, times: THRESHOLD });

	// Then: it opened at the clock's time
	await t.step("three in a row open it", () => {
		assertEquals(
			breaker.state(),
			Open(START_MS),
			"the failure that meets the threshold should open it, at the clock's time",
		);

		assert(
			breaker.isOpen() && !breaker.isClosed() && !breaker.isHalfOpen(),
			"only isOpen should hold for an open breaker",
		);
	});
});

Deno.test("an open breaker turns calls away without running them", async (t) => {
	/**
	 * The fake clock's time throughout: the breaker trips before the clock
	 * moves, so it opens at this time, and a turnaway's snapshot names it.
	 */
	const START_MS = 1_000;

	/** How many failures in a row trip the breaker. */
	const THRESHOLD = 3;

	/** What a policy that fails open answers a turned-away call with. */
	const STAND_IN = "cached";

	// Given: an open breaker, still cooling down
	const { breaker } = breakerOnFakeClock({
		start: START_MS,
		threshold: THRESHOLD,
		cooldownMs: 500,
	});
	await failCalls({ breaker, times: THRESHOLD });

	// Given: a call to the dependency that counts its runs
	let runs = 0;
	const counted = new Recovery<string, string, never>(() => {
		runs += 1;
		return resolved(Ok(result.Ok("pong")));
	});

	// When: the call is guarded with a policy that fails closed
	const closedOutcome = await breaker
		.guard({ recovery: counted, whenOpen: failClosed })
		.run("ping")
		.wait();
	// {}

	// Then: it is blocked, naming the snapshot and the reason
	await t.step("failing closed blocks it", () => {
		const turnaway = turnawayOf(closedOutcome);

		assertEquals(
			turnaway.reason,
			"cooling down",
			"an open breaker should turn a call away while it cools down",
		);

		assertEquals(
			turnaway.state,
			Open(START_MS),
			"the turnaway should name the open snapshot, opened at the start",
		);
	});

	// When: the call is guarded with a policy that fails open with a stand-in
	const openOutcome = await breaker
		.guard({ recovery: counted, whenOpen: () => FailedOpen(STAND_IN) })
		.run("ping")
		.wait();
	// {}

	// Then: the stand-in answers it, and the call never ran either time
	await t.step("failing open answers with the stand-in", () => {
		assertEquals(
			openOutcome,
			Ok(result.Ok(STAND_IN)),
			"failing open should settle the call Ok with the stand-in",
		);

		assertEquals(runs, 0, "a turned-away call should never run");

		assert(breaker.isOpen(), "turning calls away should leave it open");
	});
});

Deno.test("after the cooldown, one call runs as the trial and its result decides", async (t) => {
	/** How many failures in a row trip the breaker. */
	const THRESHOLD = 3;

	/** How long the breaker cools down before it lets a trial through. */
	const COOLDOWN_MS = 500;

	/** The trial's answer. */
	const REPLY = "pong";

	/**
	 * The generation the breaker recloses at: one per failure that tripped
	 * it, then one each for the probe, the trial and the trial's success.
	 */
	const RECLOSED_ERA = THRESHOLD + 3;

	// Given: an open breaker whose cooldown has passed
	const { breaker, advance } = breakerOnFakeClock({
		start: 1_000,
		threshold: THRESHOLD,
		cooldownMs: COOLDOWN_MS,
	});
	await failCalls({ breaker, times: THRESHOLD });
	advance(COOLDOWN_MS);

	// When: a call comes in, and is held in flight
	const { recovery, settle } = callHeldInFlight<string, string>();
	const first = breaker.guard({ recovery, whenOpen: failClosed }).run("ping");

	// Then: it is the trial, and the breaker is half open with it in flight
	await t.step("the call is admitted as the trial", () => {
		assertEquals(
			breaker.state(),
			HalfOpen(1),
			"the first call after the cooldown should be the one trial in flight",
		);
	});

	// When: a second call comes in while the trial is in flight
	const second = await breaker
		.guard({ recovery: answering, whenOpen: failClosed })
		.run("ping")
		.wait();
	// {}

	// Then: it is turned away, one trial at a time
	await t.step("a second trial is turned away", () => {
		assertEquals(
			turnawayOf(second).reason,
			"trial in flight",
			"a half-open breaker should turn a call away while its trial runs",
		);
	});

	// When: the trial succeeds
	settle(Ok(result.Ok(REPLY)));

	// Then: the breaker closes, in a new era
	await t.step("a successful trial closes it", async () => {
		assertEquals(
			await first.wait(),
			Ok(result.Ok(REPLY)),
			"the trial should settle with its own answer",
		);

		assertEquals(
			breaker.state(),
			Closed({ failures: 0, era: RECLOSED_ERA }),
			"a successful trial should close the breaker in a new era",
		);
	});
});

Deno.test("a failed trial opens the breaker again, from the trial's time", async () => {
	/** The fake clock's time when the breaker first opens. */
	const START_MS = 1_000;

	/** How many failures in a row trip the breaker. */
	const THRESHOLD = 3;

	/** How long the clock moves before the trial: past the 500 ms cooldown. */
	const WAITED_MS = 600;

	// Given: a breaker opened at the start, whose cooldown has passed
	const { breaker, advance } = breakerOnFakeClock({
		start: START_MS,
		threshold: THRESHOLD,
		cooldownMs: 500,
	});
	await failCalls({ breaker, times: THRESHOLD });
	advance(WAITED_MS);

	// When: the trial fails
	const outcome = await breaker
		.guard({ recovery: timingOut, whenOpen: failClosed })
		.run("ping")
		.wait();
	// {}

	// Then: the call's own error comes back, and the breaker reopened now
	assert(outcome.unwrap().isErr(), "a failed trial should settle Err");
	const error = outcome.unwrap().unwrapErr();

	assert(error.isFailed(), "a failed trial's guard error should be Failed");

	assertEquals(
		error.unwrapFailed(),
		"timeout",
		"the guard error should hold the call's own error",
	);

	assertEquals(
		breaker.state(),
		Open(START_MS + WAITED_MS),
		"a failed trial should reopen the breaker at the trial's time",
	);
});

Deno.test("a call let through while closed is never taken for the trial", async () => {
	/** The fake clock's time when the breaker first opens. */
	const START_MS = 1_000;

	/** How many failures in a row trip the breaker. */
	const THRESHOLD = 3;

	/** How long the breaker cools down before it lets a trial through. */
	const COOLDOWN_MS = 500;

	// Given: a breaker on a fake clock
	const { breaker, advance } = breakerOnFakeClock({
		start: START_MS,
		threshold: THRESHOLD,
		cooldownMs: COOLDOWN_MS,
	});

	// Given: a slow call, let through while the breaker is closed
	const slow = callHeldInFlight<string, string>();
	const straggler = breaker
		.guard({ recovery: slow.recovery, whenOpen: failClosed })
		.run("ping");
	// {}

	// Given: the breaker trips and cools down while the slow call is in flight
	await failCalls({ breaker, times: THRESHOLD });
	advance(COOLDOWN_MS);

	// Given: the trial, let through and held in flight
	const trialCall = callHeldInFlight<string, string>();
	const trialRun = breaker
		.guard({ recovery: trialCall.recovery, whenOpen: failClosed })
		.run("ping");
	// {}

	// When: the slow call succeeds before the trial settles
	slow.settle(Ok(result.Ok("late pong")));

	// Then: its caller gets the answer, but the breaker is still half open
	// Its admission says it got through closed, so it can't be the trial.
	assertEquals(
		await straggler.wait(),
		Ok(result.Ok("late pong")),
		"the straggler's caller should still get its answer",
	);

	assertEquals(
		breaker.state(),
		HalfOpen(1),
		"a straggler's success should not close the breaker",
	);

	// When: the trial itself fails
	trialCall.settle(Ok(result.Err("timeout")));
	await trialRun.wait();

	// Then: the trial's failure alone decided, reopening at the trial's time
	assertEquals(
		breaker.state(),
		Open(START_MS + COOLDOWN_MS),
		"the trial's failure should reopen the breaker",
	);
});

Deno.test("a call let through in an earlier closed era doesn't count in a later one", async (t) => {
	/** How many failures in a row trip the breaker. */
	const THRESHOLD = 3;

	/** How long the breaker cools down before it lets a trial through. */
	const COOLDOWN_MS = 500;

	/**
	 * The generation the breaker recloses at: one per failure that tripped
	 * it, then one each for the probe, the trial and the trial's success.
	 */
	const RECLOSED_ERA = THRESHOLD + 3;

	// Given: a breaker on a fake clock, and a slow call let through while closed
	const { breaker, advance } = breakerOnFakeClock({
		start: 1_000,
		threshold: THRESHOLD,
		cooldownMs: COOLDOWN_MS,
	});
	const slow = callHeldInFlight<string, string>();
	const straggler = breaker
		.guard({ recovery: slow.recovery, whenOpen: failClosed })
		.run("ping");
	// {}

	// Given: the breaker trips, and a successful trial closes it in a new era
	await failCalls({ breaker, times: THRESHOLD });
	advance(COOLDOWN_MS);
	await breaker
		.guard({ recovery: answering, whenOpen: failClosed })
		.run("ping")
		.wait();
	// {}
	const reclosed = breaker.state();

	assertEquals(
		reclosed,
		Closed({ failures: 0, era: RECLOSED_ERA }),
		"the successful trial should close the breaker in a new era",
	);

	// When: the slow call from the first era fails
	slow.settle(Ok(result.Err("timeout")));

	// Then: its own error comes back, and the new era did not count it
	await t.step("the straggler's failure is not counted", async () => {
		const outcome = await straggler.wait();

		assert(
			outcome.unwrap().isErr(),
			"the straggler should settle with its error",
		);

		assertStrictEquals(
			breaker.state(),
			reclosed,
			"a failure from an earlier era should leave the snapshot as it was",
		);
	});

	// When: two calls are let through in the new era, and fail one after another
	const first = callHeldInFlight<string, string>();
	const second = callHeldInFlight<string, string>();
	const firstRun = breaker
		.guard({ recovery: first.recovery, whenOpen: failClosed })
		.run("ping");
	const secondRun = breaker
		.guard({ recovery: second.recovery, whenOpen: failClosed })
		.run("ping");
	first.settle(Ok(result.Err("timeout")));
	await firstRun.wait();
	second.settle(Ok(result.Err("timeout")));
	await secondRun.wait();

	// Then: both count, though the first moved the generation past the second's
	await t.step("results from the current era still count", () => {
		assertEquals(
			breaker.state(),
			Closed({ failures: 2, era: RECLOSED_ERA }),
			"both failures from the current era should count",
		);
	});
});

Deno.test("a panic in the call passes through, and counts as a failure", async () => {
	// Given: a closed breaker that opens on the first failure
	const breaker = new Breaker({
		clock: () => 0,
		panics: definePanicRuntime(),
		trips: consecutiveFailures(1),
	});

	// Given: a call to the dependency that panics
	const bug = new Error("bug");
	const panicking = new Recovery<string, string, never>(() => {
		return resolved(Panicked(bug));
	});

	// When: the call runs
	const outcome = await breaker
		.guard({ recovery: panicking, whenOpen: failClosed })
		.run("ping")
		.wait();
	// {}

	// Then: the panic comes back as it was, and the breaker opened
	assert(outcome.isPanicked(), "the guarded call should settle Panicked");

	assert(breaker.state().isOpen(), "a panic should count as a failure");

	assertStrictEquals(
		outcome.unwrapPanicked(),
		bug,
		"the guard should pass the call's own panic through",
	);
});

Deno.test("a guard over a synchronous recovery settles synchronously", () => {
	// Given: a closed breaker and a synchronous recovery
	const { breaker } = breakerOnFakeClock({
		start: 1_000,
		threshold: 3,
		cooldownMs: 500,
	});

	// When: the guarded call runs
	const running: Vow<Guarded<string, string, Turnaway>> = breaker
		.guard({ recovery: answering, whenOpen: failClosed })
		.run("ping");
	// {}

	// Then: it has already settled
	assertEquals(
		settledAtOnce(running),
		Ok(result.Ok("pong")),
		"the guarded call should settle with the recovery's answer",
	);
});

Deno.test("the v1 defaults open after 5 failures and probe after 30 seconds", async () => {
	/** How many failures in a row trip a breaker by default. */
	const DEFAULT_THRESHOLD = 5;

	/** How long a breaker cools down by default before a trial. */
	const DEFAULT_COOLDOWN_MS = 30_000;

	// Given: a breaker with the default rules, on a fake clock
	let now = 0;
	const breaker = new Breaker({
		clock: () => now,
		panics: definePanicRuntime(),
	});
	const failing = breaker.guard({ recovery: timingOut, whenOpen: failClosed });

	// When: it fails four, then five times
	await failCalls({ breaker, times: DEFAULT_THRESHOLD - 1 });
	const afterFour = breaker.state();
	await failing.run("ping").wait();

	// Then: the fifth opened it
	assertEquals(
		afterFour,
		Closed({ failures: DEFAULT_THRESHOLD - 1, era: 0 }),
		"four failures should leave the breaker closed",
	);

	assertEquals(
		breaker.state(),
		Open(0),
		"the fifth failure in a row should open it",
	);

	// When: a call comes in just before, then at, 30 seconds
	now = DEFAULT_COOLDOWN_MS - 1;
	const early = await failing.run("ping").wait();
	now = DEFAULT_COOLDOWN_MS;
	await failing.run("ping").wait();

	// Then: the first was turned away, the second ran as the trial and failed
	assertEquals(
		turnawayOf(early).reason,
		"cooling down",
		"a call before the cooldown ends should be turned away",
	);

	assertEquals(
		breaker.state(),
		Open(DEFAULT_COOLDOWN_MS),
		"the call at the cooldown should run as the trial, and its failure reopen it",
	);
});

Deno.test("state() is a snapshot that stays narrowed", async () => {
	/** How many failures in a row trip the breaker. */
	const THRESHOLD = 3;

	// Given: a closed breaker's snapshot, narrowed
	const { breaker } = breakerOnFakeClock({
		start: 1_000,
		threshold: THRESHOLD,
		cooldownMs: 500,
	});
	const snapshot = breaker.state();

	assert(snapshot.isClosed(), "a new breaker should be closed");

	// When: the breaker trips
	await failCalls({ breaker, times: THRESHOLD });

	// Then: the snapshot still holds its count, and the breaker moved on
	// The narrowed snapshot reads as a count, so it is typed as one.
	const { failures }: { failures: number } = enumMini.union(snapshot);

	assertEquals(failures, 0, "the old snapshot should keep its count");

	assert(breaker.isOpen(), "the breaker itself should have opened");
});

Deno.test("generation() counts every transition, and a turnaway leaves it", async (t) => {
	/** How many failures in a row trip the breaker. */
	const THRESHOLD = 2;

	/** How long the breaker cools down before it lets a trial through. */
	const COOLDOWN_MS = 500;

	// Given: a new breaker that trips on two failures in a row
	const { breaker, advance } = breakerOnFakeClock({
		start: 1_000,
		threshold: THRESHOLD,
		cooldownMs: COOLDOWN_MS,
	});

	// Then: it has made no transition yet
	await t.step("a new breaker is at generation 0", () => {
		assertEquals(
			breaker.generation(),
			0,
			"a new breaker should be at generation 0",
		);
	});

	// When: a call fails while closed, one short of tripping
	await failCalls({ breaker, times: 1 });

	// Then: the counted failure was one transition
	await t.step("a counted failure moves it", () => {
		assertEquals(
			breaker.generation(),
			1,
			"a failure counted while closed should be a transition",
		);
	});

	// When: a second failure trips the breaker
	await failCalls({ breaker, times: 1 });

	// Then: the trip was one more
	await t.step("a trip moves it", () => {
		assertEquals(
			breaker.generation(),
			2,
			"tripping open should be a transition",
		);
	});

	// When: a call comes in while the breaker cools down
	const coolingDown = await breaker
		.guard({ recovery: answering, whenOpen: failClosed })
		.run("ping")
		.wait();
	// {}

	// Then: it was turned away, and the generation stayed
	await t.step("a turnaway while cooling down leaves it", () => {
		assertEquals(
			turnawayOf(coolingDown).reason,
			"cooling down",
			"a call before the cooldown should be turned away",
		);

		assertEquals(
			breaker.generation(),
			2,
			"a refused probe should leave the generation as it was",
		);
	});

	// When: after the cooldown, a call comes in and is held in flight
	advance(COOLDOWN_MS);
	const { recovery, settle } = callHeldInFlight<string, string>();
	const trialRun = breaker
		.guard({ recovery, whenOpen: failClosed })
		.run("ping");

	// Then: the probe and the trial were two transitions
	await t.step("a probe and a trial each move it", () => {
		assertEquals(
			breaker.generation(),
			4,
			"the probe to half open and the trial it admits should each be a transition",
		);
	});

	// When: a second call comes in while the trial is in flight
	const trialInFlight = await breaker
		.guard({ recovery: answering, whenOpen: failClosed })
		.run("ping")
		.wait();
	// {}

	// Then: it was turned away, and the generation stayed
	await t.step("a turnaway while a trial is in flight leaves it", () => {
		assertEquals(
			turnawayOf(trialInFlight).reason,
			"trial in flight",
			"a second trial should be turned away",
		);

		assertEquals(
			breaker.generation(),
			4,
			"a refused trial should leave the generation as it was",
		);
	});

	// When: the trial succeeds
	settle(Ok(result.Ok("pong")));
	await trialRun.wait();

	// Then: its settling was one more
	await t.step("a trial settling moves it", () => {
		assertEquals(
			breaker.generation(),
			5,
			"the trial's success closing the breaker should be a transition",
		);
	});
});

Deno.test("generation() goes on moving within a closed era, which stays where it closed", async (t) => {
	/** How many failures in a row trip the breaker. */
	const THRESHOLD = 2;

	/** How long the breaker cools down before it lets a trial through. */
	const COOLDOWN_MS = 500;

	/**
	 * The generation the breaker recloses at: one per failure that tripped
	 * it, then one each for the probe, the trial and the trial's success.
	 */
	const RECLOSED_AT = THRESHOLD + 3;

	// Given: a new breaker, closed at generation 0
	const { breaker, advance } = breakerOnFakeClock({
		start: 1_000,
		threshold: THRESHOLD,
		cooldownMs: COOLDOWN_MS,
	});

	// When: a call fails while closed
	await failCalls({ breaker, times: 1 });

	// Then: the generation moved, and the era stayed at the one it closed at
	await t.step("a counted result moves the generation, not the era", () => {
		assertEquals(
			breaker.generation(),
			1,
			"the counted failure should move the generation",
		);

		assertEquals(
			breaker.state(),
			Closed({ failures: 1, era: 0 }),
			"the era should stay the generation the breaker closed at",
		);
	});

	// When: the breaker trips, and a successful trial closes it again
	await failCalls({ breaker, times: THRESHOLD - 1 });
	advance(COOLDOWN_MS);
	await breaker
		.guard({ recovery: answering, whenOpen: failClosed })
		.run("ping")
		.wait();
	// {}

	// Then: the new era is the generation it closed at
	await t.step("a breaker closes in the era of its generation", () => {
		assertEquals(
			breaker.generation(),
			RECLOSED_AT,
			"the closing transition should leave the breaker at its generation",
		);

		assertEquals(
			breaker.state(),
			Closed({ failures: 0, era: RECLOSED_AT }),
			"the new era should be the generation the breaker closed at",
		);
	});

	// When: a call succeeds in the new era
	await breaker
		.guard({ recovery: answering, whenOpen: failClosed })
		.run("ping")
		.wait();
	// {}

	// Then: the success moved the generation past the era, which stayed
	await t.step(
		"a success while closed moves the generation past the era",
		() => {
			assertEquals(
				breaker.generation(),
				RECLOSED_AT + 1,
				"a success counted while closed should be a self-transition",
			);

			assertEquals(
				breaker.state(),
				Closed({ failures: 0, era: RECLOSED_AT }),
				"the era should not move within a closed stretch",
			);
		},
	);
});

Deno.test("a stand-in has the guarded recovery's own residue type", () => {
	// Given: a breaker and a recovery with a number residue
	const { breaker } = breakerOnFakeClock({
		start: 1_000,
		threshold: 3,
		cooldownMs: 500,
	});
	const price = succeed<string, number>(42);

	// When: it is guarded with a number stand-in, and with failClosed
	const cached = breaker.guard({
		recovery: price,
		whenOpen: () => FailedOpen(40),
	});
	const strict = breaker.guard({ recovery: price, whenOpen: failClosed });

	// Then: the residue stays a number, never a union
	assertType<
		IsExact<typeof cached, Recovery<string, number, GuardError<never, never>>>
	>(true);
	assertType<
		IsExact<
			typeof strict,
			Recovery<string, number, GuardError<never, Turnaway>>
		>
	>(true);

	// Then: a stand-in of another type is rejected
	// @ts-expect-error a string stand-in for a number residue
	breaker.guard({ recovery: price, whenOpen: () => FailedOpen("40") });
});

Deno.test("a breaker hands out main values", async (t) => {
	// Given: a breaker and a guarded call that fails
	const { breaker } = breakerOnFakeClock({
		start: 1_000,
		threshold: 3,
		cooldownMs: 500,
	});
	const failing = breaker.guard({ recovery: timingOut, whenOpen: failClosed });

	// When: the call runs, and the v1 policy answers a turnaway
	const running = failing.run("ping");
	const outcome = await running.wait();
	const policy = failClosed({ state: breaker.state(), reason: "busy" });

	// Then: they are main values, methods and all
	await t.step("a guarded call is a main Vow", () => {
		assertInstanceOf(running, Vow, "a guarded call should be a main Vow");
	});
	await t.step("a guarded call settles with a main Outcome", () => {
		assertInstanceOf(
			outcome,
			Outcome,
			"a guarded call should settle with a main Outcome",
		);

		assert(outcome.unwrap().isErr(), "the failed call should settle Err");
	});
	await t.step("failClosed answers with a main FailureMode", () => {
		assertInstanceOf(
			policy,
			FailureMode,
			"failClosed should answer with a main FailureMode",
		);

		assert(policy.isFailedClosed(), "failClosed should fail closed");
	});
});

Deno.test("a trial whose report panics settles Panicked and releases its slot", async (t) => {
	/** The fake clock's time when the breaker first opens. */
	const START_MS = 1_000;

	/** How long the breaker cools down before it lets a trial through. */
	const COOLDOWN_MS = 500;

	/**
	 * The clock read that throws: the first failure opens the breaker (1),
	 * the probe checks the cooldown (2), and the trial's failure reopens it (3).
	 */
	const FAILING_READ = 3;

	// Given: a breaker that opens on one failure, whose clock panics when
	// the trial's failure reopens it
	const { panics, reported } = recordingPanics();
	const offline = new Panic({ message: "clock offline", cause: null });
	const { clock, advance, reads } = clockFailingOnRead({
		start: START_MS,
		failingRead: FAILING_READ,
		error: offline,
	});
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(COOLDOWN_MS),
	});

	// Given: the breaker opened by a failing call, and its cooldown passed
	const failing = breaker.guard({ recovery: timingOut, whenOpen: failClosed });
	await failing.run("ping").wait();
	advance(COOLDOWN_MS);

	// When: a trial fails, and its report panics on the clock
	const tried = failing.run("ping");

	// Then: the trial settles at once with the clock's panic, reported once
	await t.step("the call settles Panicked with the report's panic", () => {
		const outcome = settledAtOnce(tried);

		assert(outcome.isPanicked(), "the trial should settle Panicked");

		assertStrictEquals(
			outcome.unwrapPanicked(),
			offline,
			"the trial should settle with the clock's panic",
		);

		assertEquals(
			reported,
			[offline],
			"the clock's panic should be reported once",
		);
	});
	await t.step("the slot is free, without reading the clock", () => {
		assertEquals(
			breaker.state(),
			HalfOpen(0),
			"the trial's slot should be released",
		);

		assertEquals(
			reads(),
			FAILING_READ,
			"releasing the slot should not read the clock again",
		);
	});

	// When: another call comes
	const later = await failing.run("ping").wait();

	// Then: it runs as the trial, and its failure reopens the breaker
	await t.step("the next call runs as the trial", () => {
		assert(
			later.unwrap().isErr(),
			"the next trial should settle with its error",
		);

		assert(
			later.unwrap().unwrapErr().isFailed(),
			"the next trial should have run and failed on its own",
		);

		assert(breaker.isOpen(), "its failure should reopen the breaker");
	});
});

Deno.test("a closed call whose trip rule panics settles Panicked and leaves the count", async (t) => {
	/** How many failures in a row the trip rule asks for. */
	const THRESHOLD = 3;

	/** The time the trip rule is asked that throws: for the second failure. */
	const FAILING_ASK = 2;

	// Given: a closed breaker whose trip rule panics the second time it is asked
	const { panics, reported } = recordingPanics();
	const broken = new Panic({ message: "trip rule broken", cause: null });
	let asked = 0;
	const breaker = new Breaker({
		clock: () => 0,
		panics,
		trips: ({ failures }) => {
			asked += 1;
			if (asked === FAILING_ASK) throw broken;
			return failures >= THRESHOLD;
		},
	});

	// Given: one failure already counted
	const failing = breaker.guard({ recovery: timingOut, whenOpen: failClosed });
	await failing.run("ping").wait();
	const before = breaker.state();

	// When: another call fails, and its report panics in the trip rule
	const outcome = await failing.run("ping").wait();

	// Then: the call settles with the panic, reported once
	await t.step("the call settles Panicked with the rule's panic", () => {
		assert(outcome.isPanicked(), "the call should settle Panicked");

		assertStrictEquals(
			outcome.unwrapPanicked(),
			broken,
			"the call should settle with the trip rule's panic",
		);

		assertEquals(
			reported,
			[broken],
			"the trip rule's panic should be reported once",
		);
	});

	// Then: the count is unchanged, and the next failure counts as usual
	await t.step("the count is left as it was", async () => {
		assertEquals(
			before,
			Closed({ failures: 1, era: 0 }),
			"the first failure should have been counted",
		);

		assertEquals(
			breaker.state(),
			before,
			"the failure whose report panicked should not be counted",
		);
		await failing.run("ping").wait();

		assertEquals(
			breaker.state(),
			Closed({ failures: 2, era: 0 }),
			"the next failure should count as usual",
		);
	});
});

Deno.test("a whenOpen that throws settles the turned-away call Panicked", async (t) => {
	// Given: a breaker opened by one failure
	const { panics, reported } = recordingPanics();
	const breaker = new Breaker({
		clock: () => 0,
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(500),
	});
	await failCalls({ breaker, times: 1 });

	// Given: a guard whose open-state policy throws
	const offline = new Panic({ message: "cache offline", cause: null });
	const guarded = breaker.guard({
		recovery: answering,
		whenOpen: () => {
			throw offline;
		},
	});

	// When: a call is turned away while cooling down
	const turnedAway = guarded.run("ping");

	// Then: it settles at once with the policy's panic, reported once
	await t.step("the call settles Panicked with the policy's panic", () => {
		const outcome = settledAtOnce(turnedAway);

		assert(outcome.isPanicked(), "the call should settle Panicked");

		assertStrictEquals(
			outcome.unwrapPanicked(),
			offline,
			"the call should settle with the policy's panic",
		);

		assertEquals(
			reported,
			[offline],
			"the policy's panic should be reported once",
		);
	});
	await t.step("the breaker is left as it was", () => {
		assert(breaker.isOpen(), "a policy's panic should leave it open");
	});
});

Deno.test("a whenOpen's foreign throw settles the call Panicked with its wrapper, reported once", async () => {
	/** What the policy throws: no Panic, and no identity. */
	const THROWN = "cache offline";

	// Given: a breaker opened by one failure
	const { panics, reported } = recordingPanics();
	const breaker = new Breaker({
		clock: () => 0,
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(500),
	});
	await failCalls({ breaker, times: 1 });

	// Given: a guard whose open-state policy throws a string
	const guarded = breaker.guard({
		recovery: answering,
		whenOpen: () => {
			throw THROWN;
		},
	});

	// When: a call is turned away, and its panic crosses another boundary
	const outcome = settledAtOnce(guarded.run("ping"));
	const outer = settledAtOnce(panics.catchUnwind(() => outcome.unwrap()));

	// Then: the call settled with a Panic of the string
	const payload = outcome.unwrapPanicked();

	assertInstanceOf(payload, Panic, "a foreign throw should settle as a Panic");

	assertStrictEquals(
		payload.cause,
		THROWN,
		"the panic's cause should be what the policy threw",
	);

	// Then: both boundaries carried it, and it was reported once
	assertStrictEquals(
		outer.unwrapPanicked(),
		payload,
		"the outer boundary should carry the same wrapper",
	);

	assertEquals(reported, [payload], "a foreign throw should be reported once");
});

Deno.test("a whenOpen that throws for a call turned away later settles it Panicked", async () => {
	// Given: an open breaker whose probe rule, once armed, makes one guarded
	// call from inside the machine's queue, and a policy that always throws
	const { panics, reported } = recordingPanics();
	const { whenOpen, thrown } = throwingPolicy();
	const { guarded, arm, inner } = await openBreakerWithReentrantProbe({
		panics,
		whenOpen,
	});
	arm(true);

	// When: an outer call is turned away, and its probe queues the inner call
	const outer = await guarded.run("outer").wait();

	// Then: both calls settle Panicked, each with its own policy panic,
	// reported once each; nothing escapes the outer call
	const queued = inner();

	assert(queued !== undefined, "the probe rule should have made the call");
	const outcomes = [outer, settledAtOnce(queued)];
	const payloads = outcomes.map((outcome) => {
		assert(outcome.isPanicked(), "each call should settle Panicked");
		return outcome.unwrapPanicked();
	});

	assertEquals(thrown.length, 2, "the policy should have run once per call");

	assertEquals(
		new Set(payloads),
		new Set(thrown),
		"each call should settle with a policy panic of its own",
	);

	assertEquals(
		new Set(reported),
		new Set(thrown),
		"every policy panic should be reported",
	);

	assertEquals(reported.length, 2, "each panic should be reported once");
});

Deno.test("a whenOpen double fault settles the call with the policy's panic and escapes", async (t) => {
	// Given: a breaker opened by one failure
	const { panics, reported } = panicsWhoseFirstReportFails();
	const breaker = new Breaker({
		clock: () => 0,
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(500),
	});
	await failCalls({ breaker, times: 1 });

	// Given: a guard whose policy throws a fresh error, and a hook that
	// throws while it reports the first one
	const { whenOpen, thrown } = throwingPolicy();
	const guarded = breaker.guard({ recovery: answering, whenOpen });

	// When: a call is turned away at once
	const escaped = assertThrows(
		() => guarded.run("ping"),
		"the double fault should escape the call",
	);

	// Then: the hook's failure escapes the call, the policy's panic reported once
	await t.step("the double fault escapes the call", () => {
		assert(
			isPanicHookFailure(escaped),
			"what escapes should be the hook's failure",
		);

		assertStrictEquals(
			Issue.fromMini(escaped.cause).value().payload,
			thrown[0],
			"the hook's failure should carry the policy's panic",
		);

		assertEquals(
			reported,
			[thrown[0]],
			"the policy's panic should be reported once",
		);
	});
	await t.step("a later call is answered as usual", () => {
		const outcome = settledAtOnce(guarded.run("ping"));

		assert(outcome.isPanicked(), "a later call should settle Panicked");

		assertStrictEquals(
			outcome.unwrapPanicked(),
			thrown[1],
			"a later call should settle with its own policy panic",
		);
	});
});

Deno.test("a queued whenOpen double fault settles that call, escapes once, and strands nothing", async (t) => {
	// Given: an open breaker whose probe rule, once armed, makes one guarded
	// call from inside the machine's queue, and a policy that throws
	const { panics, reported } = panicsWhoseFirstReportFails();
	const { whenOpen, thrown } = throwingPolicy();
	const { breaker, guarded, arm, inner } = await openBreakerWithReentrantProbe({
		panics,
		whenOpen,
	});
	arm(true);

	// When: an outer call is turned away, and its probe queues the inner call,
	// whose policy panic the hook fails to report
	// The queued call's policy runs first, inside the drain, so it is reported first.
	const escaped = assertThrows(
		() => guarded.run("outer"),
		"the double fault should escape the outer call",
	);

	// Then: the double fault escapes once the queue drained, and the hook saw
	// only the policies' panics, never its own failure
	await t.step("the double fault escapes, not reported again", () => {
		assert(
			isPanicHookFailure(escaped),
			"what escapes should be the hook's failure",
		);

		assertStrictEquals(
			Issue.fromMini(escaped.cause).value().payload,
			thrown[0],
			"the hook's failure should carry the queued call's policy panic",
		);

		assertEquals(
			reported,
			thrown,
			"the hook should see only the policies' panics",
		);
	});

	// Then: the queued call settled Panicked with its policy's own panic
	await t.step("the queued call settles with the policy's panic", () => {
		const queued = inner();

		assert(queued !== undefined, "the probe rule should have made the call");
		const outcome = settledAtOnce(queued);

		assert(outcome.isPanicked(), "the queued call should settle Panicked");

		assertStrictEquals(
			outcome.unwrapPanicked(),
			thrown[0],
			"the queued call should settle with its own policy panic",
		);
	});
	await t.step("the breaker isn't stranded", () => {
		arm(false);
		const later = guarded.run("later").value();

		assert(later.isSome(), "a later call should settle at once");

		assert(breaker.isOpen(), "the breaker should still be open");
	});
});

Deno.test("an async trial that panicked keeps its own panic when its report panics too", async (t) => {
	/** The fake clock's time when the breaker first opens. */
	const START_MS = 1_000;

	/** How long the breaker cools down before it lets a trial through. */
	const COOLDOWN_MS = 500;

	/**
	 * The clock read that throws: the first failure opens the breaker (1),
	 * the probe checks the cooldown (2), and the trial's failure reopens it (3).
	 */
	const FAILING_READ = 3;

	// Given: a breaker that opens on one failure, whose clock panics when
	// the trial's failure reopens it
	const { panics, reported } = recordingPanics();
	const offline = new Panic({ message: "clock offline", cause: null });
	const { clock, advance } = clockFailingOnRead({
		start: START_MS,
		failingRead: FAILING_READ,
		error: offline,
	});
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(COOLDOWN_MS),
	});

	// Given: the breaker opened by a failing call, and its cooldown passed
	await breaker
		.guard({ recovery: timingOut, whenOpen: failClosed })
		.run("a")
		.wait();
	// {}
	advance(COOLDOWN_MS);

	// Given: a trial held in flight
	const { recovery, settle } = callHeldInFlight<string, string>();
	const tried = breaker.guard({ recovery, whenOpen: failClosed }).run("trial");

	// When: a call races the trial in flight
	const raced = await breaker
		.guard({ recovery: answering, whenOpen: failClosed })
		.run("race")
		.wait();
	// {}

	// Then: it is turned away, the trial's slot still taken
	await t.step("a racing call is turned away", () => {
		assertEquals(
			turnawayOf(raced).reason,
			"trial in flight",
			"a call racing the trial should be turned away",
		);

		assertEquals(
			breaker.state(),
			HalfOpen(1),
			"the trial's slot should still be taken",
		);
	});

	// When: the trial's recovery panics, and its report panics on the clock
	const own = new Panic({ message: "trial panicked", cause: null });
	settle(Panicked(own));
	const outcome = await tried.wait();

	// Then: it keeps its own panic, the hook saw only the report's, and the
	// slot is free
	await t.step("the call keeps its own panic", () => {
		assert(outcome.isPanicked(), "the trial should settle Panicked");

		assertStrictEquals(
			outcome.unwrapPanicked(),
			own,
			"the trial should keep its own panic, not the report's",
		);

		assertEquals(
			reported,
			[offline],
			"the hook should see only the report's panic",
		);

		assertEquals(
			breaker.state(),
			HalfOpen(0),
			"the trial's slot should be released",
		);
	});
});

Deno.test("an async trial that failed settles with its report's panic", async () => {
	/** The fake clock's time when the breaker first opens. */
	const START_MS = 1_000;

	/** How long the breaker cools down before it lets a trial through. */
	const COOLDOWN_MS = 500;

	/**
	 * The clock read that throws: the first failure opens the breaker (1),
	 * the probe checks the cooldown (2), and the trial's failure reopens it (3).
	 */
	const FAILING_READ = 3;

	// Given: a breaker that opens on one failure, whose clock panics when
	// the trial's failure reopens it
	const { panics, reported } = recordingPanics();
	const offline = new Panic({ message: "clock offline", cause: null });
	const { clock, advance } = clockFailingOnRead({
		start: START_MS,
		failingRead: FAILING_READ,
		error: offline,
	});
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(COOLDOWN_MS),
	});

	// Given: the breaker opened by a failing call, and its cooldown passed
	await breaker
		.guard({ recovery: timingOut, whenOpen: failClosed })
		.run("a")
		.wait();
	// {}
	advance(COOLDOWN_MS);

	// Given: a trial held in flight
	const { recovery, settle } = callHeldInFlight<string, string>();
	const tried = breaker.guard({ recovery, whenOpen: failClosed }).run("trial");

	// When: the trial fails later, and its report panics on the clock
	settle(Ok(result.Err("timeout")));
	const outcome = await tried.wait();

	// Then: the call settles with the report's panic, reported once, and the
	// slot is free
	assert(outcome.isPanicked(), "the trial should settle Panicked");

	assertStrictEquals(
		outcome.unwrapPanicked(),
		offline,
		"a failed trial should settle with its report's panic",
	);

	assertEquals(
		reported,
		[offline],
		"the report's panic should be reported once",
	);

	assertEquals(
		breaker.state(),
		HalfOpen(0),
		"the trial's slot should be released",
	);
});

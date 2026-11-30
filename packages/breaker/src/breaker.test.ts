import { isolate, union, unionKinds } from "@sekhmet/enum/core/mini";
import { FailedOpen, FailureMode } from "@sekhmet/enum/failure-mode";
import { isSome, unwrap as unwrapOption } from "@sekhmet/enum/option/mini";
import type { Recovery as MainRecovery } from "@sekhmet/issue/recovery";
import { fail, Recovery, succeed } from "@sekhmet/issue/recovery/mini";
import { definePanicRuntime, isPanicHookFailure } from "@sekhmet/panic";
// Main outcomes, since a guard is a main Recovery and settles with them.
import {
	Err,
	Outcome as MainOutcome,
	Ok,
	Panicked,
} from "@sekhmet/panic/outcome";
import {
	isErr,
	isPanicked,
	type Outcome,
	unwrapErr,
	unwrapPanicked,
} from "@sekhmet/panic/outcome/mini";
import { Vow as MainVow } from "@sekhmet/vow";
import {
	resolved,
	type Vow,
	value,
	vowWithResolver,
	wait,
} from "@sekhmet/vow/mini";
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

/** A breaker on a fake clock, opening after 3 failures for 500 ms. */
function fakeBreaker(): {
	readonly breaker: Breaker;
	readonly advance: (ms: number) => void;
} {
	let now = 1_000;
	const breaker = new Breaker({
		clock: () => now,
		panics: definePanicRuntime(),
		trips: consecutiveFailures(3),
		probes: cooldown(500),
	});
	return {
		breaker,
		advance: (ms) => {
			now += ms;
		},
	};
}

/** A recovery whose outcome the test settles later. */
function pending<R, E>(): {
	readonly recovery: Recovery<string, R, E>;
	readonly settle: (outcome: Outcome<R, E, unknown>) => void;
} {
	let settle = (_: Outcome<R, E, unknown>): void => {};
	const recovery = new Recovery<string, R, E>(() => {
		const { vow, resolve } = vowWithResolver<Outcome<R, E, unknown>>();
		settle = resolve;
		return vow;
	});
	return { recovery, settle: (outcome) => settle(outcome) };
}

const timeout = fail<string, string>("timeout");
const pong = succeed<string, string>("pong");

async function trip(breaker: Breaker): Promise<void> {
	const failing = breaker.guard({ recovery: timeout, whenOpen: failClosed });
	for (let i = 0; i < 3; i++) await wait(failing.run("ping"));
}

function blocked<R, E>(
	outcome: Outcome<R, GuardError<E, Turnaway>, unknown>,
): Turnaway {
	assert(isErr(outcome));
	const error = unwrapErr(outcome);

	assert(isolate(error, "Blocked"));
	return union(error);
}

Deno.test("Closed counts failures in a row and opens on the trip rule", async (t) => {
	// Given: a closed breaker, and a guarded call that fails
	const { breaker } = fakeBreaker();
	const failing = breaker.guard({ recovery: timeout, whenOpen: failClosed });
	const healthy = breaker.guard({ recovery: pong, whenOpen: failClosed });

	// When: it fails twice, then succeeds
	await wait(failing.run("ping"));
	await wait(failing.run("ping"));
	await t.step("failures are counted", () => {
		assertEquals(breaker.state(), Closed({ failures: 2, era: 0 }));
	});
	await wait(healthy.run("ping"));

	// Then: the success resets the count
	await t.step("a success resets it", () => {
		assertEquals(breaker.state(), Closed({ failures: 0, era: 0 }));
	});

	// When: it fails three times in a row
	await trip(breaker);

	// Then: it opened at the clock's time
	await t.step("three in a row open it", () => {
		assertEquals(breaker.state(), Open(1_000));

		assert(breaker.isOpen() && !breaker.isClosed() && !breaker.isHalfOpen());
	});
});

Deno.test("an open breaker turns calls away without running them", async (t) => {
	// Given: an open breaker, and a call that counts its runs
	const { breaker } = fakeBreaker();
	await trip(breaker);
	let runs = 0;
	const counted = new Recovery<string, string, never>(() => {
		runs += 1;
		return resolved(Ok("pong"));
	});

	// When: the call is guarded with a policy that fails closed
	const closedOutcome = await wait(
		breaker.guard({ recovery: counted, whenOpen: failClosed }).run("ping"),
	);

	// Then: it is blocked, naming the snapshot and the reason
	await t.step("failing closed blocks it", () => {
		const turnaway = blocked(closedOutcome);

		assertEquals(turnaway.reason, "cooling down");

		assertEquals(turnaway.state, Open(1_000));
	});

	// When: the call is guarded with a policy that fails open with a stand-in
	const openOutcome = await wait(
		breaker
			.guard({ recovery: counted, whenOpen: () => FailedOpen("cached") })
			.run("ping"),
	);

	// Then: the stand-in answers it, and the call never ran either time
	await t.step("failing open answers with the stand-in", () => {
		assertEquals(openOutcome, Ok("cached"));

		assertEquals(runs, 0);

		assert(breaker.isOpen());
	});
});

Deno.test("after the cooldown, one call runs as the trial and its result decides", async (t) => {
	// Given: an open breaker whose cooldown has passed
	const { breaker, advance } = fakeBreaker();
	await trip(breaker);
	advance(500);

	// When: a call comes in, and is held in flight
	const { recovery, settle } = pending<string, string>();
	const first = breaker.guard({ recovery, whenOpen: failClosed }).run("ping");

	// Then: it is the trial, and the breaker is half open with it in flight
	await t.step("the call is admitted as the trial", () => {
		assertEquals(breaker.state(), HalfOpen(1));
	});

	// When: a second call comes in while the trial is in flight
	const second = await wait(
		breaker.guard({ recovery: pong, whenOpen: failClosed }).run("ping"),
	);

	// Then: it is turned away, one trial at a time
	await t.step("a second trial is turned away", () => {
		assertEquals(blocked(second).reason, "trial in flight");
	});

	// When: the trial succeeds
	settle(Ok("pong"));

	// Then: the breaker closes, in a new era: three failures, a probe, the
	// trial and its success are generations 1 to 6
	await t.step("a successful trial closes it", async () => {
		assertEquals(await wait(first), Ok("pong"));

		assertEquals(breaker.state(), Closed({ failures: 0, era: 6 }));
	});
});

Deno.test("a failed trial opens the breaker again, from the trial's time", async () => {
	// Given: a breaker opened at 1 000 whose cooldown has passed
	const { breaker, advance } = fakeBreaker();
	await trip(breaker);
	advance(600);

	// When: the trial fails
	const outcome = await wait(
		breaker.guard({ recovery: timeout, whenOpen: failClosed }).run("ping"),
	);

	// Then: the call's own error comes back, and the breaker reopened now
	assert(isErr(outcome));
	const error = unwrapErr(outcome);

	assert(isolate(error, "Failed"));

	assertEquals(union(error), "timeout");

	assertEquals(breaker.state(), Open(1_600));
});

Deno.test("a call let through while closed is never taken for the trial", async () => {
	// Given: a slow call let through while closed, then the breaker trips
	const { breaker, advance } = fakeBreaker();
	const slow = pending<string, string>();
	const straggler = breaker
		.guard({ recovery: slow.recovery, whenOpen: failClosed })
		.run("ping");
	await trip(breaker);
	advance(500);

	// When: a trial is in flight, and the slow call then succeeds
	const trialCall = pending<string, string>();
	const trialRun = breaker
		.guard({ recovery: trialCall.recovery, whenOpen: failClosed })
		.run("ping");
	slow.settle(Ok("late pong"));

	// Then: the straggler's success did not close the breaker
	assertEquals(await wait(straggler), Ok("late pong"));

	assertEquals(breaker.state(), HalfOpen(1));

	// When: the trial itself fails
	trialCall.settle(Err("timeout"));
	await wait(trialRun);

	// Then: only the trial decided
	assertEquals(breaker.state(), Open(1_500));
});

Deno.test("a call let through in an earlier closed era doesn't count in a later one", async (t) => {
	// Given: a slow call let through while closed, then the breaker trips and
	// a successful trial closes it again, in a new era
	const { breaker, advance } = fakeBreaker();
	const slow = pending<string, string>();
	const straggler = breaker
		.guard({ recovery: slow.recovery, whenOpen: failClosed })
		.run("ping");
	await trip(breaker);
	advance(500);
	await wait(
		breaker.guard({ recovery: pong, whenOpen: failClosed }).run("ping"),
	);
	const reclosed = breaker.state();

	assertEquals(reclosed, Closed({ failures: 0, era: 6 }));

	// When: the slow call from the first era fails
	slow.settle(Err("timeout"));

	// Then: its own error comes back, and the new era did not count it
	await t.step("the straggler's failure is not counted", async () => {
		const outcome = await wait(straggler);

		assert(isErr(outcome));

		assertStrictEquals(breaker.state(), reclosed);
	});

	// When: two calls are let through in the new era, and fail one after another
	const first = pending<string, string>();
	const second = pending<string, string>();
	const firstRun = breaker
		.guard({ recovery: first.recovery, whenOpen: failClosed })
		.run("ping");
	const secondRun = breaker
		.guard({ recovery: second.recovery, whenOpen: failClosed })
		.run("ping");
	first.settle(Err("timeout"));
	await wait(firstRun);
	second.settle(Err("timeout"));
	await wait(secondRun);

	// Then: both count, though the first moved the generation past the second's
	await t.step("results from the current era still count", () => {
		assertEquals(breaker.state(), Closed({ failures: 2, era: 6 }));
	});
});

Deno.test("a panic in the call passes through, and counts as a failure", async () => {
	// Given: a closed breaker that opens on the first failure, and a call that panics
	const breaker = new Breaker({
		clock: () => 0,
		panics: definePanicRuntime(),
		trips: consecutiveFailures(1),
	});
	const bug = new Error("bug");
	const panicking = new Recovery<string, string, never>(() => {
		return resolved(Panicked(bug));
	});

	// When: the call runs
	const outcome = await wait(
		breaker.guard({ recovery: panicking, whenOpen: failClosed }).run("ping"),
	);

	// Then: the panic comes back as it was, and the breaker opened
	assert(isPanicked(outcome));

	assertEquals(unionKinds(breaker.state()), "Open");

	assertStrictEquals(unwrapPanicked(outcome), bug);
});

Deno.test("a guard over a synchronous recovery settles synchronously", () => {
	// Given: a closed breaker and a synchronous recovery
	const { breaker } = fakeBreaker();

	// When: the guarded call runs
	const running: Vow<Outcome<string, GuardError<string, Turnaway>, unknown>> =
		breaker.guard({ recovery: pong, whenOpen: failClosed }).run("ping");

	// Then: it has already settled
	const now = value(running);

	assert(isSome(now));

	assertEquals(union(now), Ok("pong"));
});

Deno.test("the v1 defaults open after 5 failures and probe after 30 seconds", async () => {
	// Given: a breaker with the default rules, on a fake clock
	let now = 0;
	const breaker = new Breaker({
		clock: () => now,
		panics: definePanicRuntime(),
	});
	const failing = breaker.guard({ recovery: timeout, whenOpen: failClosed });

	// When: it fails four, then five times
	for (let i = 0; i < 4; i++) await wait(failing.run("ping"));
	const afterFour = breaker.state();
	await wait(failing.run("ping"));

	// Then: the fifth opened it
	assertEquals(afterFour, Closed({ failures: 4, era: 0 }));

	assertEquals(breaker.state(), Open(0));

	// When: a call comes in just before, then at, 30 seconds
	now = 29_999;
	const early = await wait(failing.run("ping"));
	now = 30_000;
	await wait(failing.run("ping"));

	// Then: the first was turned away, the second ran as the trial and failed
	assertEquals(blocked(early).reason, "cooling down");

	assertEquals(breaker.state(), Open(30_000));
});

Deno.test("state() is a snapshot that stays narrowed", async () => {
	// Given: a closed breaker's snapshot, narrowed
	const { breaker } = fakeBreaker();
	const snapshot = breaker.state();

	assert(isolate(snapshot, "Closed"));

	// When: the breaker trips
	await trip(breaker);

	// Then: the snapshot still holds its count, and the breaker moved on
	const { failures }: { failures: number } = union(snapshot);

	assertEquals(failures, 0);

	assert(breaker.isOpen());
});

Deno.test("a stand-in has the guarded recovery's own residue type", () => {
	// Given: a breaker and a recovery with a number residue
	const { breaker } = fakeBreaker();
	const price = succeed<string, number>(42);

	// When: it is guarded with a number stand-in, and with failClosed
	const cached = breaker.guard({
		recovery: price,
		whenOpen: () => FailedOpen(40),
	});
	const strict = breaker.guard({ recovery: price, whenOpen: failClosed });

	// Then: the residue stays a number, never a union
	assertType<
		IsExact<
			typeof cached,
			MainRecovery<string, number, GuardError<never, never>>
		>
	>(true);
	assertType<
		IsExact<
			typeof strict,
			MainRecovery<string, number, GuardError<never, Turnaway>>
		>
	>(true);

	// Then: a stand-in of another type is rejected
	// @ts-expect-error a string stand-in for a number residue
	breaker.guard({ recovery: price, whenOpen: () => FailedOpen("40") });
});

Deno.test("a breaker hands out main values", async (t) => {
	// Given: a breaker and a guarded call that fails
	const { breaker } = fakeBreaker();
	const failing = breaker.guard({ recovery: timeout, whenOpen: failClosed });

	// When: the call runs, and the v1 policy answers a turnaway
	const running = failing.run("ping");
	const outcome = await running.wait();
	const policy = failClosed({ state: breaker.state(), reason: "busy" });

	// Then: they are main values, methods and all
	await t.step("a guarded call is a main Vow", () => {
		assertInstanceOf(running, MainVow);
	});
	await t.step("a guarded call settles with a main Outcome", () => {
		assertInstanceOf(outcome, MainOutcome);

		assert(outcome.isErr());
	});
	await t.step("failClosed answers with a main FailureMode", () => {
		assertInstanceOf(policy, FailureMode);

		assert(policy.isFailedClosed());
	});
});

/** A panic runtime whose hook records each payload it reports. */
function recordingPanics(): {
	readonly panics: ReturnType<typeof definePanicRuntime>;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => {
		reported.push(payload);
	});
	return { panics, reported };
}

Deno.test("a trial whose report panics settles Panicked and releases its slot", async (t) => {
	// Given: a breaker whose clock panics on its third read, the one the
	// trial's failure reopens the breaker with
	const { panics, reported } = recordingPanics();
	const offline = new Error("clock offline");
	let now = 1_000;
	let reads = 0;
	const breaker = new Breaker({
		clock: () => {
			reads += 1;
			if (reads === 3) throw offline;
			return now;
		},
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(500),
	});
	const failing = breaker.guard({ recovery: timeout, whenOpen: failClosed });
	await wait(failing.run("ping"));
	now += 500;

	// When: a trial fails, and its report panics on the clock
	const tried = failing.run("ping");

	// Then: the trial settles at once with the clock's panic, reported once
	await t.step("the call settles Panicked with the report's panic", () => {
		const settled = value(tried);

		assert(isSome(settled), "a sync guard should settle at once");
		const outcome = unwrapOption(settled);

		assert(isPanicked(outcome));

		assertStrictEquals(unwrapPanicked(outcome), offline);

		assertEquals(reported, [offline]);
	});
	await t.step("the slot is free, without reading the clock", () => {
		assertEquals(breaker.state(), HalfOpen(0));

		assertEquals(reads, 3);
	});

	// When: another call comes
	const later = await wait(failing.run("ping"));

	// Then: it runs as the trial, and its failure reopens the breaker
	await t.step("the next call runs as the trial", () => {
		assert(isErr(later));

		assert(isolate(unwrapErr(later), "Failed"));

		assert(breaker.isOpen());
	});
});

Deno.test("a closed call whose trip rule panics settles Panicked and leaves the count", async (t) => {
	// Given: a closed breaker with one failure counted, whose trip rule
	// panics when it is asked again
	const { panics, reported } = recordingPanics();
	const broken = new Error("trip rule broken");
	let asked = 0;
	const breaker = new Breaker({
		clock: () => 0,
		panics,
		trips: ({ failures }) => {
			asked += 1;
			if (asked === 2) throw broken;
			return failures >= 3;
		},
	});
	const failing = breaker.guard({ recovery: timeout, whenOpen: failClosed });
	await wait(failing.run("ping"));
	const before = breaker.state();

	// When: another call fails, and its report panics in the trip rule
	const outcome = await wait(failing.run("ping"));

	// Then: the call settles with the panic, reported once
	await t.step("the call settles Panicked with the rule's panic", () => {
		assert(isPanicked(outcome));

		assertStrictEquals(unwrapPanicked(outcome), broken);

		assertEquals(reported, [broken]);
	});

	// Then: the count is unchanged, and the next failure counts as usual
	await t.step("the count is left as it was", async () => {
		assertEquals(before, Closed({ failures: 1, era: 0 }));

		assertEquals(breaker.state(), before);
		await wait(failing.run("ping"));

		assertEquals(breaker.state(), Closed({ failures: 2, era: 0 }));
	});
});

Deno.test("a whenOpen that throws settles the turned-away call Panicked", async (t) => {
	// Given: an open breaker, and a guard whose open-state policy throws
	const { panics, reported } = recordingPanics();
	const offline = new Error("cache offline");
	const breaker = new Breaker({
		clock: () => 0,
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(500),
	});
	await trip(breaker);
	const guarded = breaker.guard({
		recovery: pong,
		whenOpen: () => {
			throw offline;
		},
	});

	// When: a call is turned away while cooling down
	const turnedAway = guarded.run("ping");

	// Then: it settles at once with the policy's panic, reported once
	await t.step("the call settles Panicked with the policy's panic", () => {
		const settled = value(turnedAway);

		assert(isSome(settled), "a sync guard should settle at once");
		const outcome = unwrapOption(settled);

		assert(isPanicked(outcome));

		assertStrictEquals(unwrapPanicked(outcome), offline);

		assertEquals(reported, [offline]);
	});
	await t.step("the breaker is left as it was", () => {
		assert(breaker.isOpen());
	});
});

Deno.test("a whenOpen that throws for a call turned away later settles it Panicked", async () => {
	// Given: an open breaker whose probe rule, once armed, makes one guarded
	// call from inside the machine's queue, and a policy that always throws
	const { panics, reported } = recordingPanics();
	const thrown: Error[] = [];
	let armed = false;
	let inner:
		| Vow<Outcome<string, GuardError<string, never>, unknown>>
		| undefined;
	const breaker: Breaker = new Breaker({
		clock: () => 0,
		panics,
		trips: consecutiveFailures(1),
		probes: () => {
			if (armed && inner === undefined) inner = guarded.run("inner");
			return false;
		},
	});
	const guarded = breaker.guard({
		recovery: pong,
		whenOpen: () => {
			const error = new Error(`cache offline ${thrown.length}`);
			thrown.push(error);
			throw error;
		},
	});
	await trip(breaker);
	armed = true;

	// When: an outer call is turned away, and its probe queues the inner call
	const outer = await wait(guarded.run("outer"));

	// Then: both calls settle Panicked, each with its own policy panic,
	// reported once each; nothing escapes the outer call
	assert(inner !== undefined, "the probe rule should have made the call");
	const settled = value(inner);

	assert(isSome(settled), "the inner call should have settled");
	const outcomes = [outer, unwrapOption(settled)];
	const payloads = outcomes.map((outcome) => {
		assert(isPanicked(outcome));
		return unwrapPanicked(outcome);
	});

	assertEquals(thrown.length, 2);

	assertEquals(new Set(payloads), new Set(thrown));

	assertEquals(new Set(reported), new Set(thrown));

	assertEquals(reported.length, 2);
});

Deno.test("a whenOpen double fault settles the call with the policy's panic and escapes", async (t) => {
	// Given: an open breaker, a policy that throws a fresh error, and a hook
	// that throws while it reports the first one
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => {
		reported.push(payload);
		if (reported.length === 1) throw new Error("reporter offline");
	});
	const thrown: Error[] = [];
	const breaker = new Breaker({
		clock: () => 0,
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(500),
	});
	await trip(breaker);
	const guarded = breaker.guard({
		recovery: pong,
		whenOpen: () => {
			const error = new Error(`cache offline ${thrown.length}`);
			thrown.push(error);
			throw error;
		},
	});

	// When: a call is turned away at once
	const escaped = assertThrows(() => guarded.run("ping"));

	// Then: the hook's failure escapes the call, the policy's panic reported once
	await t.step("the double fault escapes the call", () => {
		assert(isPanicHookFailure(escaped));

		assertStrictEquals(escaped.cause.payload, thrown[0]);

		assertEquals(reported, [thrown[0]]);
	});
	await t.step("a later call is answered as usual", () => {
		const later = value(guarded.run("ping"));

		assert(isSome(later));
		const outcome = unwrapOption(later);

		assert(isPanicked(outcome));

		assertStrictEquals(unwrapPanicked(outcome), thrown[1]);
	});
});

Deno.test("a queued whenOpen double fault settles that call, escapes once, and strands nothing", async (t) => {
	// Given: an open breaker whose probe rule, once armed, makes one guarded
	// call from inside the machine's queue; a policy that throws a fresh error;
	// and a hook that throws while it reports the first one: the queued call's,
	// whose policy runs first, inside the drain
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => {
		reported.push(payload);
		if (reported.length === 1) throw new Error("reporter offline");
	});
	const thrown: Error[] = [];
	let armed = false;
	let inner:
		| Vow<Outcome<string, GuardError<string, never>, unknown>>
		| undefined;
	const breaker: Breaker = new Breaker({
		clock: () => 0,
		panics,
		trips: consecutiveFailures(1),
		probes: () => {
			if (armed && inner === undefined) inner = guarded.run("inner");
			return false;
		},
	});
	const guarded = breaker.guard({
		recovery: pong,
		whenOpen: () => {
			const error = new Error(`cache offline ${thrown.length}`);
			thrown.push(error);
			throw error;
		},
	});
	await trip(breaker);
	armed = true;

	// When: an outer call is turned away, and its probe queues the inner call,
	// whose policy panic the hook fails to report
	const escaped = assertThrows(() => guarded.run("outer"));

	// Then: the double fault escapes once the queue drained, and the hook saw
	// only the policies' panics, never its own failure
	await t.step("the double fault escapes, not reported again", () => {
		assert(isPanicHookFailure(escaped));

		assertStrictEquals(escaped.cause.payload, thrown[0]);

		assertEquals(reported, thrown);
	});

	// Then: the queued call settled Panicked with its policy's own panic
	await t.step("the queued call settles with the policy's panic", () => {
		assert(inner !== undefined, "the probe rule should have made the call");
		const settled = value(inner);

		assert(isSome(settled), "the queued call should have settled");
		const outcome = unwrapOption(settled);

		assert(isPanicked(outcome));

		assertStrictEquals(unwrapPanicked(outcome), thrown[0]);
	});
	await t.step("the breaker isn't stranded", () => {
		armed = false;
		const later = value(guarded.run("later"));

		assert(isSome(later), "a later call should settle at once");

		assert(breaker.isOpen());
	});
});

Deno.test("an async trial that panicked keeps its own panic when its report panics too", async (t) => {
	// Given: a breaker whose clock panics on its third read, the one the
	// trial's failure reopens with, and a trial whose recovery is pending
	const { panics, reported } = recordingPanics();
	const offline = new Error("clock offline");
	let now = 1_000;
	let reads = 0;
	const breaker = new Breaker({
		clock: () => {
			reads += 1;
			if (reads === 3) throw offline;
			return now;
		},
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(500),
	});
	await wait(
		breaker.guard({ recovery: timeout, whenOpen: failClosed }).run("a"),
	);
	now += 500;
	const { recovery, settle } = pending<string, string>();
	const tried = breaker.guard({ recovery, whenOpen: failClosed }).run("trial");

	// When: a call races the trial in flight
	const raced = await wait(
		breaker.guard({ recovery: pong, whenOpen: failClosed }).run("race"),
	);

	// Then: it is turned away, the trial's slot still taken
	await t.step("a racing call is turned away", () => {
		assertEquals(blocked(raced).reason, "trial in flight");

		assertEquals(breaker.state(), HalfOpen(1));
	});

	// When: the trial's recovery panics, and its report panics on the clock
	const own = new Error("trial panicked");
	settle(Panicked(own));
	const outcome = await wait(tried);

	// Then: it keeps its own panic, the hook saw only the report's, and the
	// slot is free
	await t.step("the call keeps its own panic", () => {
		assert(isPanicked(outcome));

		assertStrictEquals(unwrapPanicked(outcome), own);

		assertEquals(reported, [offline]);

		assertEquals(breaker.state(), HalfOpen(0));
	});
});

Deno.test("an async trial that failed settles with its report's panic", async () => {
	// Given: a breaker whose clock panics on its third read, and a pending trial
	const { panics, reported } = recordingPanics();
	const offline = new Error("clock offline");
	let now = 1_000;
	let reads = 0;
	const breaker = new Breaker({
		clock: () => {
			reads += 1;
			if (reads === 3) throw offline;
			return now;
		},
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(500),
	});
	await wait(
		breaker.guard({ recovery: timeout, whenOpen: failClosed }).run("a"),
	);
	now += 500;
	const { recovery, settle } = pending<string, string>();
	const tried = breaker.guard({ recovery, whenOpen: failClosed }).run("trial");

	// When: the trial fails later, and its report panics on the clock
	settle(Err("timeout"));
	const outcome = await wait(tried);

	// Then: the call settles with the report's panic, reported once, and the
	// slot is free
	assert(isPanicked(outcome));

	assertStrictEquals(unwrapPanicked(outcome), offline);

	assertEquals(reported, [offline]);

	assertEquals(breaker.state(), HalfOpen(0));
});

import {
	Breaker,
	consecutiveFailures,
	cooldown,
	failClosed,
	type Turnaway,
} from "@sekhmet/breaker";
import type { FailureMode } from "@sekhmet/enum/failure-mode";
import { fail } from "@sekhmet/issue/recovery";
import { Lifetime } from "@sekhmet/lifetime";
import {
	definePanicRuntime,
	isPanicHookFailure,
	type PanicRuntime,
} from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { fakeClock } from "../support/mod.ts";

/** What the app's lifetime ends with. */
type AppCause = "shutdown";

/** The cause the app ends with. */
const SHUTDOWN: AppCause = "shutdown";

/** Why the price service fails the call that opens the breaker. */
const SERVICE_DOWN = "price service down";

/** The product a guarded call asks the price of. */
const SKU = "apple";

/** Failures in a row that open the breaker: the first one does. */
const TRIP_AFTER = 1;

/** How long the breaker stays open, in milliseconds; its clock never gets there. */
const COOLDOWN_MS = 1_000;

/**
 * A panic runtime whose hook records each payload, then throws `failure`:
 * every report is a double fault. `recordingPanicRuntime` (tests/support)
 * never throws, so this file builds its own.
 */
function throwingHookRuntime(failure: Error): {
	readonly panics: PanicRuntime;
	readonly reported: readonly unknown[];
} {
	const reported: unknown[] = [];
	const panics = definePanicRuntime();
	panics.setHook(({ payload }) => {
		reported.push(payload);
		throw failure;
	});

	return { panics, reported };
}

/**
 * A breaker that one failed call has opened, and a guard on the same
 * dependency whose open-state policy throws `policyBug`. Its clock never
 * moves, so every later call is turned away at once, cooling down.
 */
function openGuard({
	panics,
	policyBug,
}: {
	readonly panics: PanicRuntime;
	readonly policyBug: Error;
}) {
	const { clock } = fakeClock();
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(TRIP_AFTER),
		probes: cooldown(COOLDOWN_MS),
	});
	const fetchPrice = fail<string, string>(SERVICE_DOWN);
	breaker.guard({ recovery: fetchPrice, whenOpen: failClosed }).run(SKU);
	const throwing = (_turnaway: Turnaway): FailureMode<never, never> => {
		throw policyBug;
	};

	return {
		breaker,
		price: breaker.guard({ recovery: fetchPrice, whenOpen: throwing }),
	};
}

Deno.test("a whenOpen double fault in a sync cleanup escapes the guard, the teardown drains, and end rethrows it", () => {
	// Given: a runtime whose hook throws, an open breaker whose policy
	// throws, and an app whose middle cleanup calls the guard
	/** What the hook throws on every report. */
	const HOOK_FAILURE = new Error("telemetry offline");

	/** What the open-state policy throws: a bug in the policy. */
	const POLICY_BUG = new Error("no cached price");

	const { panics, reported } = throwingHookRuntime(HOOK_FAILURE);
	const { breaker, price } = openGuard({ panics, policyBug: POLICY_BUG });
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const log: string[] = [];
	app.defer(() => void log.push("close logs"));
	app.defer(() => void price.run(SKU));
	app.defer(() => void log.push("flush cache"));

	// When: the app ends, synchronously
	const thrown = assertThrows(
		() => app.end(SHUTDOWN),
		"end should rethrow the double fault of its synchronous teardown",
	);

	// Then: the guard's Panic (PanicHook), escaping the cleanup, faulted the
	// lifetime's boundary too, and that second fault is what end threw
	assert(
		isPanicHookFailure(thrown),
		"end should throw the lifetime boundary's Panic (PanicHook)",
	);

	const escaped = thrown.cause.payload;

	assert(
		isPanicHookFailure(escaped),
		"the cleanup should have thrown the guard's Panic (PanicHook)",
	);

	assertStrictEquals(
		escaped.cause.payload,
		POLICY_BUG,
		"the guard's double fault should carry the policy's own panic",
	);

	assertStrictEquals(
		escaped.cause.thrown,
		HOOK_FAILURE,
		"the guard's double fault should carry what the hook threw",
	);

	// Then: the hook saw the policy's panic, then the guard's escape
	assertEquals(
		reported,
		[POLICY_BUG, escaped],
		"the hook should be called once for the policy's panic and once for its escape",
	);

	// Then: the cleanups on either side still ran, and the report holds the
	// double fault end threw
	assertEquals(
		log,
		["flush cache", "close logs"],
		"the teardown should drain past the cleanup that double faulted",
	);

	const ended = app.ended
		.poll()
		.expectReady("a sync teardown should end at once");

	assertEquals(
		ended.unwrapErr().panics,
		[thrown],
		"the report should hold the double fault end rethrew",
	);

	assert(breaker.isOpen(), "a turned-away call should leave the breaker open");
});

Deno.test("a whenOpen double fault in a cleanup after an async one is in the report, and end throws nothing", async () => {
	// Given: a runtime whose hook throws, an open breaker whose policy
	// throws, and an app whose guard cleanup runs after an async one
	/** What the hook throws on every report. */
	const HOOK_FAILURE = new Error("telemetry offline");

	/** What the open-state policy throws: a bug in the policy. */
	const POLICY_BUG = new Error("no cached price");

	const { panics, reported } = throwingHookRuntime(HOOK_FAILURE);
	const { price } = openGuard({ panics, policyBug: POLICY_BUG });
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const log: string[] = [];
	app.defer(() => void log.push("close logs"));
	app.defer(() => void price.run(SKU));
	app.defer(async () => {
		await Promise.resolve();
		log.push("flush cache");
	});

	// When: the app ends, and its teardown finishes
	const ending = app.end(SHUTDOWN);
	const ended = await ending.wait();

	// Then: the teardown drained, and the report holds the lifetime
	// boundary's Panic (PanicHook) over the guard's
	assertEquals(
		log,
		["flush cache", "close logs"],
		"the teardown should drain past the cleanup that double faulted",
	);

	const [fault, ...rest] = ended.unwrapErr().panics;

	assertEquals(rest, [], "the report should hold one panic");

	assert(
		isPanicHookFailure(fault),
		"the report should hold the lifetime boundary's Panic (PanicHook)",
	);

	const escaped = fault.cause.payload;

	assert(
		isPanicHookFailure(escaped),
		"the cleanup should have thrown the guard's Panic (PanicHook)",
	);

	assertStrictEquals(
		escaped.cause.payload,
		POLICY_BUG,
		"the guard's double fault should carry the policy's own panic",
	);

	assertEquals(
		reported,
		[POLICY_BUG, escaped],
		"the hook should be called once for the policy's panic and once for its escape",
	);
});

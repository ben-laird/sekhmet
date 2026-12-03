/**
 * A double fault escapes the boundary it faulted: a panic hook that throws
 * while it reports is caught by the next boundary out. An open breaker
 * (`@sekhmet/breaker`) turns a call away with an open-state policy that
 * throws, under a panic runtime (`@sekhmet/panic`) whose hook throws too, from
 * inside an app's teardown (`@sekhmet/lifetime`). The scenarios show the
 * teardown draining past it, and where the double fault lands: rethrown by a
 * synchronous `end`, or held in the report of an asynchronous one.
 */
import {
	Breaker,
	consecutiveFailures,
	cooldown,
	failClosed,
	type Turnaway,
} from "@sekhmet/breaker";
import { fail } from "@sekhmet/breaker/recovery";
import type { FailureMode } from "@sekhmet/enum/failure-mode";
import { Issue } from "@sekhmet/issue/issue";
import { Lifetime } from "@sekhmet/lifetime";
import {
	definePanicRuntime,
	isPanicHookFailure,
	Panic,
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

/** What the hook throws on every report. */
const HOOK_FAILURE = new Error("telemetry offline");

/** What the open-state policy throws: a bug in the policy. */
function policyPanic(): Panic<null> {
	return new Panic({ message: "no cached price", cause: null });
}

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
function guardOnOpenBreaker({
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
	// The one failure TRIP_AFTER allows, so the breaker opens.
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
	// Given: a runtime whose hook throws
	const { panics, reported } = throwingHookRuntime(HOOK_FAILURE);

	// Given: an open breaker whose open-state policy throws
	const policyBug = policyPanic();
	const { breaker, price } = guardOnOpenBreaker({ panics, policyBug });

	// Given: an app whose middle cleanup calls the guard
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

	// Then: end threw the lifetime boundary's double fault
	assert(
		isPanicHookFailure(thrown),
		"end should throw the lifetime boundary's Panic (panic/PanicHookFailure)",
	);

	// Then: what faulted it is the guard's double fault, escaping the cleanup
	const escaped = Issue.fromMini(thrown.cause).value().payload;

	assert(
		isPanicHookFailure(escaped),
		"the cleanup should have thrown the guard's Panic (panic/PanicHookFailure)",
	);

	assertStrictEquals(
		Issue.fromMini(escaped.cause).value().payload,
		policyBug,
		"the guard's double fault should carry the policy's own panic",
	);

	assertStrictEquals(
		Issue.fromMini(escaped.cause).value().thrown,
		HOOK_FAILURE,
		"the guard's double fault should carry what the hook threw",
	);

	// Then: the hook saw the policy's panic, then the guard's escape
	assertEquals(
		reported,
		[policyBug, escaped],
		"the hook should be called once for the policy's panic and once for its escape",
	);

	// Then: the cleanups on either side still ran
	assertEquals(
		log,
		["flush cache", "close logs"],
		"the teardown should drain past the cleanup that double faulted",
	);

	// Then: the report holds the double fault end threw
	const ended = app.ended
		.poll()
		.expectReady("a sync teardown should end at once");
	// {}

	assertEquals(
		ended.unwrapErr().panics,
		[thrown],
		"the report should hold the double fault end rethrew",
	);

	// Then: the breaker is still open
	assert(breaker.isOpen(), "a turned-away call should leave the breaker open");
});

Deno.test("a whenOpen double fault in a cleanup after an async one is in the report, and end throws nothing", async () => {
	// Given: a runtime whose hook throws
	const { panics, reported } = throwingHookRuntime(HOOK_FAILURE);

	// Given: an open breaker whose open-state policy throws
	const policyBug = policyPanic();
	const { price } = guardOnOpenBreaker({ panics, policyBug });

	// Given: an app whose guard cleanup runs after an async one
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

	// Then: the teardown drained past the guard's cleanup
	assertEquals(
		log,
		["flush cache", "close logs"],
		"the teardown should drain past the cleanup that double faulted",
	);

	// Then: the report holds the lifetime boundary's Panic (panic/PanicHookFailure)
	const [fault, ...rest] = ended.unwrapErr().panics;

	assertEquals(rest, [], "the report should hold one panic");

	assert(
		isPanicHookFailure(fault),
		"the report should hold the lifetime boundary's Panic (panic/PanicHookFailure)",
	);

	// Then: what faulted it is the guard's double fault, over the policy's panic
	const escaped = Issue.fromMini(fault.cause).value().payload;

	assert(
		isPanicHookFailure(escaped),
		"the cleanup should have thrown the guard's Panic (panic/PanicHookFailure)",
	);

	assertStrictEquals(
		Issue.fromMini(escaped.cause).value().payload,
		policyBug,
		"the guard's double fault should carry the policy's own panic",
	);

	// Then: the hook saw the policy's panic, then the guard's escape
	assertEquals(
		reported,
		[policyBug, escaped],
		"the hook should be called once for the policy's panic and once for its escape",
	);
});

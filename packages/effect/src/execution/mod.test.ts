/**
 * The execution entrypoint's `fork`: it hands out a main `Fiber`, as
 * `@sekhmet/effect/fiber` and the root do, and mini's barrel holds the mini
 * one.
 */

import * as root from "@sekhmet/effect";
import { fork } from "@sekhmet/effect/execution";
import { Err, Ok } from "@sekhmet/enum/result";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Failure, Success } from "@/src/effect/main/mod.ts";
import * as miniEffect from "@/src/effect/mini/mod.ts";
import * as mainFiber from "@/src/fiber/main/mod.ts";
import * as miniFiber from "@/src/fiber/mini/mod.ts";
import { Failed } from "@/src/fiber-error/main/mod.ts";
import { Runtime } from "@/src/runtime/runtime.ts";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { sync } from "@/src/scheduler/schedules.ts";

/** A runtime on the sync schedule, so each fiber runs as soon as it can. */
function syncRuntime(): Runtime<void> {
	return new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
}

Deno.test("fork hands out a main Fiber for a main or a mini effect", () => {
	/** What the succeeding effect succeeds with. */
	const VALUE = 42;

	/** What the failing effect fails with. */
	const OFFLINE = "offline";

	// Given: a mini effect that succeeds, and a main one that fails
	const runtime = syncRuntime();

	// When: each is forked, and joined with main's method
	const results: unknown[] = [];
	const succeeding = fork(runtime, miniEffect.Success(VALUE));
	const failing = fork(runtime, Failure(OFFLINE));
	succeeding.join((result) => void results.push(result));
	failing.join((result) => void results.push(result));

	// Then: both are main fibers, with main results
	assertEquals(
		[succeeding, failing].map((fiber) => fiber instanceof mainFiber.Fiber),
		[true, true],
		"fork should hand out a main Fiber",
	);

	assertEquals(
		results,
		[Ok(VALUE), Err(Failed(OFFLINE))],
		"join should hand out main results",
	);
});

Deno.test("execution, fiber and the root share one main fork, and mini has its own", () => {
	// Given: the entrypoints that export a fork

	// When / Then: execution's and the root's are main fiber's
	assertStrictEquals(fork, mainFiber.fork, "execution's fork should be main's");

	assertStrictEquals(root.fork, mainFiber.fork, "the root's should be too");

	// Then: mini's hands out a mini fiber
	assertEquals(
		miniFiber.fork(syncRuntime(), Success(0)) instanceof mainFiber.Fiber,
		false,
		"mini's fork should hand out a mini Fiber",
	);
});

Deno.test("fork's type names the main Fiber and takes a mini effect", () => {
	// Given: an effect typed as mini
	const effect: miniEffect.Effect<void, number, string> = Success(0);

	// When: it is forked
	const fiber = fork(syncRuntime(), effect);

	// Then: the fiber is typed as main's
	assertType<IsExact<typeof fiber, mainFiber.Fiber<void, number, string>>>(
		true,
	);

	// Then: an effect that reads more than the runtime supplies is refused
	const readsName: miniEffect.Effect<{ name: string }, number, string> =
		Success(0);

	// @ts-expect-error the runtime supplies no name
	fork(syncRuntime(), readsName);

	assertEquals(
		fiber instanceof mainFiber.Fiber,
		true,
		"the fiber should be the main Fiber its type says",
	);
});

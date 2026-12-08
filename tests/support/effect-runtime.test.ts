/**
 * `effectRuntime` builds a runtime whose fibers run on the schedule it is
 * given: inside the fork under `sync`, on a later microtask under
 * `microtask`.
 */

import { Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { microtask, sync } from "@sekhmet/effect/scheduler";
import { assertEquals } from "@std/assert";
import { effectRuntime } from "./effect-runtime.ts";

/** The value each fiber succeeds with. */
const ANSWER = 42;

Deno.test("a sync effect runtime runs a fiber inside the fork", () => {
	// Given: a runtime on the sync schedule
	const runtime = effectRuntime(sync());
	const results: unknown[] = [];

	// When: a fiber is forked on it, and joined
	fork(runtime, Success(ANSWER)).join((result) => results.push(result));

	// Then: it has already completed
	assertEquals(
		results.length,
		1,
		"a fiber on a sync runtime should complete before fork returns",
	);
});

Deno.test("a microtask effect runtime runs a fiber on a later microtask", async () => {
	// Given: a runtime on the microtask schedule
	const runtime = effectRuntime(microtask());
	const results: unknown[] = [];

	// When: a fiber is forked on it, and joined
	fork(runtime, Success(ANSWER)).join((result) => results.push(result));
	const beforeTick = results.length;
	await Promise.resolve();

	// Then: it completed only after a microtask
	assertEquals(
		beforeTick,
		0,
		"a fiber on a microtask runtime should not run inside the fork",
	);

	assertEquals(
		results.length,
		1,
		"a fiber on a microtask runtime should complete on a later microtask",
	);
});

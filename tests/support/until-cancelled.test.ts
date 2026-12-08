/**
 * `untilCancelled` is an effect whose fiber runs until it is cancelled, then
 * runs its cleanup once.
 */

import { fork } from "@sekhmet/effect/fiber";
import { sync } from "@sekhmet/effect/scheduler";
import { assertEquals } from "@std/assert";
import { effectRuntime } from "./effect-runtime.ts";
import { untilCancelled } from "./until-cancelled.ts";

Deno.test("untilCancelled runs its cleanup once, when its fiber is cancelled", () => {
	// Given: a fiber running untilCancelled, counting its cleanups
	let cleanups = 0;
	const fiber = fork(
		effectRuntime(sync()),
		untilCancelled({ onCancel: () => void cleanups++ }),
	);
	const beforeCancel = cleanups;

	// When: the fiber is cancelled twice
	fiber.cancel();
	fiber.cancel();

	// Then: the cleanup had not run before, and ran once after
	assertEquals(beforeCancel, 0, "the cleanup should not run before a cancel");

	assertEquals(
		cleanups,
		1,
		"the cleanup should run once, however often the fiber is cancelled",
	);
});

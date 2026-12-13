/**
 * `untilCanceled` is an effect whose fiber runs until it is canceled, then
 * runs its cleanup once.
 */

import { fork } from "@sekhmet/effect/fiber";
import { sync } from "@sekhmet/effect/scheduler";
import { assertEquals } from "@std/assert";
import { effectRuntime } from "./effect-runtime.ts";
import { untilCanceled } from "./until-canceled.ts";

Deno.test("untilCanceled runs its cleanup once, when its fiber is canceled", () => {
	// Given: a fiber running untilCanceled, counting its cleanups
	let cleanups = 0;
	const fiber = fork(
		effectRuntime(sync()),
		untilCanceled({ onCancel: () => void cleanups++ }),
	);
	const beforeCancel = cleanups;

	// When: the fiber is canceled twice
	fiber.cancel();
	fiber.cancel();

	// Then: the cleanup had not run before, and ran once after
	assertEquals(beforeCancel, 0, "the cleanup should not run before a cancel");

	assertEquals(
		cleanups,
		1,
		"the cleanup should run once, however often the fiber is canceled",
	);
});

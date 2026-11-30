/**
 * `fiberToVow` turns a fiber's result into a vow of main values: resolved at
 * once for a fiber that has completed, pending while it runs.
 */

import { Failure, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Cancelled, Failed } from "@sekhmet/effect/fiber-error";
import { sync } from "@sekhmet/effect/scheduler";
import { Err, Ok } from "@sekhmet/enum/result";
import { assert, assertEquals } from "@std/assert";
import { effectRuntime } from "./effect-runtime.ts";
import { fiberToVow } from "./fiber-to-vow.ts";
import { untilCancelled } from "./until-cancelled.ts";

Deno.test("fiberToVow resolves at once with a completed fiber's success or failure", () => {
	// Given: a sync runtime, a value and an error
	/** What the succeeding fiber returns. */
	const ANSWER = 42;

	/** What the failing fiber fails with. */
	const NOT_FOUND = "not found";

	const runtime = effectRuntime(sync());

	// When: a fiber that succeeds and one that fails are turned into vows
	const succeeded = fiberToVow(fork(runtime, Success(ANSWER)));
	const failed = fiberToVow(fork(runtime, Failure(NOT_FOUND)));

	// Then: each vow is already resolved with the fiber's result
	assertEquals(
		succeeded.poll().expectReady("a completed fiber's vow should be ready"),
		Ok(ANSWER),
		"the vow should hold the fiber's success",
	);

	assertEquals(
		failed.poll().expectReady("a completed fiber's vow should be ready"),
		Err(Failed(NOT_FOUND)),
		"the vow should hold the fiber's typed failure as a main FiberError",
	);
});

Deno.test("fiberToVow stays pending while the fiber runs, and resolves when it is cancelled", () => {
	// Given: a fiber that runs until cancelled
	const fiber = fork(
		effectRuntime(sync()),
		untilCancelled({ onCancel: () => undefined }),
	);

	// When: its vow is taken, then the fiber is cancelled
	const result = fiberToVow(fiber);
	const pendingBeforeCancel = result.isPending();
	fiber.cancel();

	// Then: the vow was pending, and now holds the cancellation
	assert(pendingBeforeCancel, "a running fiber's vow should be pending");

	assertEquals(
		result.poll().expectReady("a cancelled fiber's vow should be ready"),
		Err(Cancelled()),
		"the vow should resolve Cancelled once the fiber is cancelled",
	);
});

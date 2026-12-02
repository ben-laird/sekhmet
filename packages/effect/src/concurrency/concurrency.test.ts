/**
 * Mini's concurrent operators: `zip` and `zipWith` run two effects on their
 * own fibers, and `joinEffect` waits for a fiber as an effect.
 */

import * as miniResult from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import { joinEffect, zip, zipWith } from "@/src/concurrency/concurrency.ts";
import {
	Async,
	type Continuation,
	Ready,
} from "@/src/continuation/main/mod.ts";
import * as miniEffect from "@/src/effect/mini/mod.ts";
import * as miniEffectError from "@/src/effect-error/mini/mod.ts";
import { fork } from "@/src/execution/execution.ts";
import * as miniFiber from "@/src/fiber/mini/mod.ts";
import * as miniFiberError from "@/src/fiber-error/mini/mod.ts";
import { Runtime } from "@/src/runtime/runtime.ts";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { sync } from "@/src/scheduler/schedules.ts";

// --- harness ---

function forkSync<I, T, E>(
	effect: miniEffect.Effect<I, T, E>,
	input: I,
): miniFiber.Fiber<I, T, E> {
	return fork(
		new Runtime({
			input,
			config: { scheduler: new Scheduler({ schedule: sync() }) },
		}),
		effect,
	);
}

/** Observes a fiber's result as soon as it settles. */
function probe<I, T, E>(
	fiber: miniFiber.Fiber<I, T, E>,
): () => miniFiberError.FiberResult<T, E> | undefined {
	let outcome: miniFiberError.FiberResult<T, E> | undefined;
	miniFiber.join(fiber, (result) => {
		outcome = result;
	});
	return () => outcome;
}

/** An Async effect the test settles by hand, counting cleanups. */
function controlled<T, E>(): {
	effect: miniEffect.Effect<void, T, E>;
	settle: (result: miniEffect.EffectResult<T, E>) => void;
	cleanups: () => number;
} {
	let resolver:
		| ((c: Continuation<miniEffect.EffectResult<T, E>>) => void)
		| undefined;
	// {}
	let cleanupCalls = 0;
	return {
		effect: new miniEffect.Effect(() => {
			return Async((resolve) => {
				resolver = resolve;
				return () => {
					cleanupCalls++;
				};
			});
		}),
		settle: (result) => resolver?.(Ready(result)),
		cleanups: () => cleanupCalls,
	};
}

const succeed = <T>(value: T): miniEffect.Effect<void, T, string> => {
	return miniEffect.Success(value);
};

// --- zip ---

Deno.test("zip() pairs two successes as [left, right]", () => {
	// Given: two successful effects
	/** The left side's value. */
	const LEFT = 1;

	/** The right side's value. */
	const RIGHT = "a";

	// When: zipping and running them
	const result = probe(
		forkSync(zip(succeed(LEFT), succeed(RIGHT)), undefined),
	)();

	// Then: the pair, in argument order
	assertEquals(
		result,
		miniResult.Ok([LEFT, RIGHT]),
		"zip() should succeed with both values, in argument order",
	);
});

Deno.test("zip() gives both sides the same input", () => {
	// Given: two effects that read their input
	/** The input both sides receive. */
	const INPUT = 10;

	const left = new miniEffect.Effect<number, number, never>((n) => {
		return Ready(miniResult.Ok(n + 1));
	});
	const right = new miniEffect.Effect<number, number, never>((n) => {
		return Ready(miniResult.Ok(n * 2));
	});

	// When: zipping and running with an input
	const result = probe(forkSync(zip(left, right), INPUT))();

	// Then: each side saw the input
	assertEquals(
		result,
		miniResult.Ok([INPUT + 1, INPUT * 2]),
		"each side of a zip should receive the zip's input",
	);
});

Deno.test("zip() keeps argument order regardless of completion order", async (t) => {
	for (const order of ["left-first", "right-first"] as const) {
		await t.step(order, () => {
			// Given: two async sides
			/** The left side's value. */
			const LEFT = "L";

			/** The right side's value. */
			const RIGHT = "R";

			const left = controlled<string, string>();
			const right = controlled<string, string>();
			const result = probe(forkSync(zip(left.effect, right.effect), undefined));

			// When: they settle in the given order
			if (order === "left-first") {
				left.settle(miniResult.Ok(LEFT));
				right.settle(miniResult.Ok(RIGHT));
			} else {
				right.settle(miniResult.Ok(RIGHT));
				left.settle(miniResult.Ok(LEFT));
			}

			// Then: the pair is always [left, right]
			assertEquals(
				result(),
				miniResult.Ok([LEFT, RIGHT]),
				"zip() should pair values in argument order, whichever settles first",
			);
		});
	}
});

Deno.test("zip() waits for both sides", () => {
	// Given: one immediate side and one async side
	/** The immediate left side's value. */
	const LEFT = 1;

	/** The async right side's value. */
	const RIGHT = 2;

	const right = controlled<number, string>();
	const result = probe(forkSync(zip(succeed(LEFT), right.effect), undefined));
	const before = result();

	// When: the async side settles
	right.settle(miniResult.Ok(RIGHT));

	// Then: the pair arrives only then
	assertEquals(
		before,
		undefined,
		"zip() should not settle while one side is still pending",
	);

	assertEquals(
		result(),
		miniResult.Ok([LEFT, RIGHT]),
		"zip() should settle with the pair once both sides have",
	);
});

Deno.test("zip() fails fast with the first typed failure and cancels the other side", () => {
	// Given: a left side that suspends and a right side that fails
	/** The right side's typed error. */
	const RIGHT_ERROR = "right failed";

	const left = controlled<number, string>();

	// When: zipping and running
	const result = probe(
		forkSync(zip(left.effect, miniEffect.Failure(RIGHT_ERROR)), undefined),
	)();

	// Then: the failure surfaces and the suspended side was cleaned up
	assertEquals(
		result,
		miniResult.Err(miniFiberError.Failed(RIGHT_ERROR)),
		"zip() should fail with the first side's typed failure",
	);

	assertEquals(
		left.cleanups(),
		1,
		"zip() should cancel the suspended side, running its cleanup once",
	);
});

Deno.test("zip() never starts a side that is still queued when the other fails", () => {
	// Given: a left side that fails immediately and a right side tracking its start
	/** The left side's typed error. */
	const LEFT_ERROR = "left failed";

	let rightStarted = false;
	const right = new miniEffect.Effect<void, number, string>(() => {
		rightStarted = true;
		return Ready(miniResult.Ok(1));
	});

	// When: zipping and running
	const result = probe(
		forkSync(zip(miniEffect.Failure(LEFT_ERROR), right), undefined),
	)();

	// Then: the failure surfaces and the right side was cancelled before it ran
	assertEquals(
		result,
		miniResult.Err(miniFiberError.Failed(LEFT_ERROR)),
		"zip() should fail with the left side's typed failure",
	);

	assertEquals(
		rightStarted,
		false,
		"zip() should cancel a still-queued side before it starts",
	);
});

Deno.test("zip() surfaces a side's exception as a panic", () => {
	// Given: a right side settling with an exception
	/** The exception the right side settles with. */
	const BOOM = new Error("boom");

	const right = new miniEffect.Effect<void, number, string>(() => {
		return Ready(miniResult.Err(miniEffectError.ExceptionOccurred(BOOM)));
	});

	// When: zipping and running
	const result = probe(forkSync(zip(succeed(1), right), undefined))();

	// Then: the zip panics with that exception
	assertEquals(
		result,
		miniResult.Err(miniFiberError.Panicked(BOOM)),
		"a side's exception should make the zip panic with it",
	);
});

Deno.test("zip() ignores a later outcome once settled", () => {
	// Given: two async sides, the first of which fails
	/** The exception the left side settles with. */
	const BOOM = new Error("boom");

	const left = controlled<number, string>();
	const right = controlled<number, string>();
	const result = probe(forkSync(zip(left.effect, right.effect), undefined));

	// When: the left fails, then the right tries to succeed
	left.settle(miniResult.Err(miniEffectError.ExceptionOccurred(BOOM)));
	right.settle(miniResult.Ok(2));

	// Then: the first outcome stands
	assertEquals(
		result(),
		miniResult.Err(miniFiberError.Panicked(BOOM)),
		"a settled zip should keep its first outcome",
	);
});

// --- zipWith ---

Deno.test("zipWith() combines both values, in argument order", () => {
	// Given: two successful effects, and a function that combines them
	/** The left side's value. */
	const LEFT = "Ada";

	/** The right side's value. */
	const RIGHT = 2;

	const combine = ([name, posts]: [string, number]) => `${name} has ${posts}`;

	// When: zipping them with it and running
	const result = probe(
		forkSync(
			zipWith(succeed(LEFT), { other: succeed(RIGHT), combine }),
			undefined,
		),
	)();

	// Then: the function saw the left value first
	assertEquals(
		result,
		miniResult.Ok(combine([LEFT, RIGHT])),
		"zipWith() should combine both values, in argument order",
	);
});

Deno.test("zipWith() gives both sides the same input", () => {
	// Given: two effects that read their input
	/** The input both sides receive. */
	const INPUT = 10;

	const left = new miniEffect.Effect<number, number, never>((n) => {
		return Ready(miniResult.Ok(n + 1));
	});
	const right = new miniEffect.Effect<number, number, never>((n) => {
		return Ready(miniResult.Ok(n * 2));
	});

	// When: zipping them with a sum and running with an input
	const result = probe(
		forkSync(
			zipWith(left, { other: right, combine: ([a, b]) => a + b }),
			INPUT,
		),
	)();

	// Then: each side saw the input
	assertEquals(
		result,
		miniResult.Ok(INPUT + 1 + INPUT * 2),
		"each side of a zipWith should receive its input",
	);
});

// --- joinEffect ---

Deno.test("joinEffect() yields a pending fiber's success once it settles", () => {
	// Given: a fiber suspended on async work, and an effect joining it
	/** What the joined fiber's work succeeds with. */
	const VALUE = "done";

	const work = controlled<string, string>();
	const target = forkSync(work.effect, undefined);
	const joined = probe(forkSync(joinEffect(target), undefined));
	const before = joined();

	// When: the work settles
	work.settle(miniResult.Ok(VALUE));

	// Then: the joining effect succeeds with the value
	assertEquals(
		before,
		undefined,
		"the joining effect should wait while its fiber is pending",
	);

	assertEquals(
		joined(),
		miniResult.Ok(VALUE),
		"the joining effect should succeed with the fiber's value",
	);
});

Deno.test("joinEffect() yields an already-complete fiber's result", () => {
	// Given: a fiber that has already completed
	/** What the completed fiber succeeded with. */
	const VALUE = "ready";

	const target = forkSync(succeed(VALUE), undefined);

	// When: joining it as an effect
	const joined = probe(forkSync(joinEffect(target), undefined));

	// Then: the joining effect succeeds with the value
	assertEquals(
		joined(),
		miniResult.Ok(VALUE),
		"joining a complete fiber should succeed with its value at once",
	);
});

Deno.test("joinEffect() turns the fiber's error into a typed failure", async (t) => {
	await t.step("Failed", () => {
		// Given: a fiber that will fail with a typed error
		/** The joined fiber's typed error. */
		const ERROR = "bad";

		const work = controlled<string, string>();
		const target = forkSync(work.effect, undefined);
		const joined = probe(forkSync(joinEffect(target), undefined));

		// When: the work fails
		work.settle(miniResult.Err(miniEffectError.Failed(ERROR)));

		// Then: the fiber error is the joiner's typed failure
		assertEquals(
			joined(),
			miniResult.Err(miniFiberError.Failed(miniFiberError.Failed(ERROR))),
			"a fiber's typed failure should be the joiner's typed failure",
		);
	});

	await t.step("Panicked", () => {
		// Given: a fiber that will settle with an exception
		/** The exception the joined fiber's work raises. */
		const BOOM = new Error("boom");

		const work = controlled<string, string>();
		const target = forkSync(work.effect, undefined);
		const joined = probe(forkSync(joinEffect(target), undefined));

		// When: the work raises an exception
		work.settle(miniResult.Err(miniEffectError.ExceptionOccurred(BOOM)));

		// Then: even a panic is surfaced as a typed failure of the joiner
		assertEquals(
			joined(),
			miniResult.Err(miniFiberError.Failed(miniFiberError.Panicked(BOOM))),
			"a fiber's panic should be the joiner's typed failure",
		);
	});

	await t.step("Cancelled", () => {
		// Given: a pending fiber and an effect joining it
		const work = controlled<string, string>();
		const target = forkSync(work.effect, undefined);
		const joined = probe(forkSync(joinEffect(target), undefined));

		// When: the target is cancelled
		miniFiber.cancel(target);

		// Then: the cancellation is the joiner's typed failure
		assertEquals(
			joined(),
			miniResult.Err(miniFiberError.Failed(miniFiberError.Cancelled())),
			"a fiber's cancellation should be the joiner's typed failure",
		);
	});
});

Deno.test("cancelling a zip cancels each side exactly once", () => {
	// Given: a zip suspended on two async sides
	const left = controlled<number, string>();
	const right = controlled<number, string>();
	const fiber = forkSync(zip(left.effect, right.effect), undefined);
	const result = probe(fiber);

	// When: cancelling the zip
	miniFiber.cancel(fiber);

	// Then: it is cancelled and each side was cleaned up once
	assertEquals(
		result(),
		miniResult.Err(miniFiberError.Cancelled<string>()),
		"a cancelled zip should complete as Cancelled",
	);

	assertEquals(
		left.cleanups(),
		1,
		"cancelling a zip should clean up its left side once",
	);

	assertEquals(
		right.cleanups(),
		1,
		"cancelling a zip should clean up its right side once",
	);
});

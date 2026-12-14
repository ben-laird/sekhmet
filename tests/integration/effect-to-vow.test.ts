/**
 * An `@sekhmet/effect` fiber's result as an `@sekhmet/vow` `Vow`. Under the
 * `sync` schedule the vow is resolved before `fork` returns; under
 * `microtask` and `macrotask` it is pending until the scheduler runs its
 * turn. Either way, a chain on the vow settles to the same value, as a
 * success or a typed failure (compare `sync-settlement.test.ts`).
 *
 * @module
 */

import { type Effect, Failure, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import {
	macrotask,
	microtask,
	type ScheduleFn,
	sync,
} from "@sekhmet/effect/scheduler";
import type { Result } from "@sekhmet/enum/result";
import { matrix } from "@sekhmet/matrix";
import { assertEquals } from "@std/assert";
import { FakeTime } from "@std/testing/time";
import { effectRuntime, fiberToVow } from "../support/mod.ts";

/** When a scheduler runs a fiber's turns. */
type ScheduleName = "sync" | "microtask" | "macrotask";

/** Whether the checkout effect succeeds or fails with its typed error. */
type Ending = "succeeds" | "fails";

/** Why a checkout fails. */
type CheckoutError = "cart/Empty";

/** The cart's subtotal, in cents. */
const SUBTOTAL_CENTS = 1000;

/** The tax added to the subtotal, in cents. */
const TAX_CENTS = 80;

/** The receipt line a successful checkout chains to. */
const RECEIPT = `total: ${SUBTOTAL_CENTS + TAX_CENTS}`;

/** Why the failing checkout fails. */
const EMPTY_CART: CheckoutError = "cart/Empty";

/** The line the chain turns a failure into. */
const REFUSAL = `refused: ${EMPTY_CART}`;

/** Each schedule a fiber can run on. */
const SCHEDULES: Record<ScheduleName, () => ScheduleFn> = {
	sync: () => sync,
	microtask: () => microtask,
	macrotask: () => macrotask(),
};

/** Every schedule, crossed with both endings. */
const CASES = matrix({
	schedule: ["sync", "microtask", "macrotask"] satisfies ScheduleName[],
	ending: ["succeeds", "fails"] satisfies Ending[],
});

/**
 * The checkout effect: the subtotal with tax added, or a typed failure for
 * an empty cart.
 *
 * @param ending Whether the checkout succeeds or fails
 * @returns The effect
 */
function checkout(ending: Ending): Effect<void, number, CheckoutError> {
	if (ending === "fails") return Failure(EMPTY_CART);
	return Success(SUBTOTAL_CENTS).map((cents) => cents + TAX_CENTS);
}

/**
 * The line a checkout's result chains to: its receipt, or why it was
 * refused.
 *
 * @param result The checkout fiber's result
 * @returns The line
 */
function receiptLine(
	result: Result<number, FiberError<CheckoutError>>,
): string {
	if (result.isOk()) return `total: ${result.unwrap()}`;
	return `refused: ${result.unwrapErr().unwrapFailed()}`;
}

for (const { schedule, ending } of CASES) {
	Deno.test(`a fiber's result as a vow is ready at once only under sync, and chains the same on any schedule (${schedule}, checkout ${ending})`, async () => {
		// Given: faked timers, so a macrotask turn runs without a real wait
		using time = new FakeTime();

		// Given: a runtime on the schedule, and the line the chain should reach
		const runtime = effectRuntime(SCHEDULES[schedule]());
		const expected = ending === "succeeds" ? RECEIPT : REFUSAL;

		// When: the checkout is forked, and its result chained as a vow
		const result = fiberToVow(fork(runtime, checkout(ending)));
		const line = result.map(receiptLine);

		// Then: before any tick, the chain is pending exactly when the
		// schedule yields
		assertEquals(
			line.isPending(),
			schedule !== "sync",
			"the chain should be pending only when the fiber runs on a later tick",
		);

		// When: the scheduler's turns run
		await time.runAllAsync();

		// Then: the chain settled to the same line, whatever the schedule
		assertEquals(
			line.poll().expectReady("the chain should settle once its turns run"),
			expected,
			"the chain should settle to the same line on every schedule",
		);
	});
}

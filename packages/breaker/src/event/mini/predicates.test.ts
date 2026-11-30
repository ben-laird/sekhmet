/**
 * How the `BreakerEvent` predicates tell an event's kind: each holds for
 * its own kind, a result's or a release's narrows the event to its
 * admission, and its `…And` form tests that admission too.
 */

import { union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	type BreakerEvent,
	failure,
	probe,
	release,
	success,
	trial,
} from "./core.ts";
import {
	isFailure,
	isFailureAnd,
	isProbe,
	isRelease,
	isReleaseAnd,
	isSuccess,
	isSuccessAnd,
	isTrial,
} from "./predicates.ts";

/** A call let through while closed, at generation 1. */
const closedCall = { through: "closed", generation: 1 } as const;

Deno.test("each predicate holds for its own kind only", () => {
	// Given: one event of each kind
	const events: BreakerEvent[] = [
		success(closedCall),
		failure(closedCall),
		probe(),
		trial(),
		release(closedCall),
	];

	// When: each predicate tests every event
	const table = [isSuccess, isFailure, isProbe, isTrial, isRelease].map(
		(is) => {
			return events.map((event) => is(event));
		},
	);

	// Then: each holds on the diagonal alone
	assertEquals(
		table,
		[
			[true, false, false, false, false],
			[false, true, false, false, false],
			[false, false, true, false, false],
			[false, false, false, true, false],
			[false, false, false, false, true],
		],
		"each event predicate should hold for its own kind only",
	);
});

Deno.test("isSuccess and isFailure narrow to the admission", () => {
	// Given: a success, typed as any event
	const event: BreakerEvent = success(closedCall);

	// When: it is narrowed

	// Then: its admission reads directly
	assert(isSuccess(event), "a success should be a success");

	assertEquals(
		union(event).generation,
		closedCall.generation,
		"a narrowed success should read its admission's generation",
	);

	// Given: a failure, typed as any event
	const failed: BreakerEvent = failure(closedCall);

	// Then: it narrows the same way
	assert(isFailure(failed), "a failure should be a failure");

	assertEquals(
		union(failed).through,
		closedCall.through,
		"a narrowed failure should read how its call got through",
	);
});

Deno.test("isSuccessAnd and isFailureAnd test the admission too", async (t) => {
	// Given: a closed call's success and failure
	const succeeded: BreakerEvent = success(closedCall);
	const failed: BreakerEvent = failure(closedCall);

	// When: each is tested for its kind and for a trial's admission

	// Then: the kind must match and the predicate must hold
	await t.step("the predicate decides on the right kind", () => {
		assertEquals(
			isSuccessAnd(succeeded, (a) => a.through === "closed"),
			true,
			"isSuccessAnd should hold when its predicate holds",
		);

		assertEquals(
			isSuccessAnd(succeeded, (a) => a.through === "trial"),
			false,
			"isSuccessAnd should not hold when its predicate fails",
		);

		assertEquals(
			isFailureAnd(failed, (a) => a.generation === closedCall.generation),
			true,
			"isFailureAnd should hold when its predicate holds",
		);
	});
	await t.step("the wrong kind never holds", () => {
		assertEquals(
			isSuccessAnd(failed, () => true),
			false,
			"isSuccessAnd should not hold for a failure",
		);

		assertEquals(
			isFailureAnd(succeeded, () => true),
			false,
			"isFailureAnd should not hold for a success",
		);
	});
});

Deno.test("an …And test on a narrowed event keeps its false branch", () => {
	// Given: an event already narrowed to success
	const event: BreakerEvent = success(closedCall);

	assert(isSuccess(event), "a success should be a success");

	// When: a failing predicate is tested on it
	const trialOnly = isSuccessAnd(event, (a) => a.through === "trial");

	// Then: it doesn't hold, and the false branch still holds the success
	assertEquals(trialOnly, false, "a predicate that fails should not hold");
	if (!isSuccessAnd(event, (a) => a.through === "trial")) {
		assertType<IsExact<typeof event, never>>(false);

		assertEquals(
			union(event).through,
			closedCall.through,
			"the false branch should still read the success's admission",
		);
	}
});

Deno.test("isRelease narrows to the admission, and isReleaseAnd tests it", () => {
	/** A trial's admission, at generation 3, whose slot a release frees. */
	const RELEASED = { through: "trial", generation: 3 } as const;

	// Given: a release of a trial, and an event of another kind
	const released: BreakerEvent = release(RELEASED);
	const other: BreakerEvent = probe();

	// When: each is tested, the admission by its predicate too
	const isTrialRelease = (event: BreakerEvent): boolean => {
		return isReleaseAnd(event, ({ through }) => through === "trial");
	};

	// Then: only the release passes, and its admission reads directly
	assert(isRelease(released), "a release should be a release");

	assertEquals(
		union(released),
		RELEASED,
		"a narrowed release should read its admission",
	);

	assertEquals(
		[isTrialRelease(released), isTrialRelease(other)],
		[true, false],
		"isReleaseAnd should hold only for a release whose predicate holds",
	);

	assertEquals(
		isReleaseAnd(release(closedCall), ({ through }) => through === "trial"),
		false,
		"isReleaseAnd should not hold when its predicate fails",
	);
});

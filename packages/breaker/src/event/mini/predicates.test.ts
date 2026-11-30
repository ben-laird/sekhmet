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
	assertEquals(table, [
		[true, false, false, false, false],
		[false, true, false, false, false],
		[false, false, true, false, false],
		[false, false, false, true, false],
		[false, false, false, false, true],
	]);
});

Deno.test("isSuccess and isFailure narrow to the admission", () => {
	// Given: a success, typed as any event
	const event: BreakerEvent = success(closedCall);

	// When: it is narrowed

	// Then: its admission reads directly
	assert(isSuccess(event));

	assertEquals(union(event).generation, 1);
	const failed: BreakerEvent = failure(closedCall);

	assert(isFailure(failed));

	assertEquals(union(failed).through, "closed");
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
		);

		assertEquals(
			isSuccessAnd(succeeded, (a) => a.through === "trial"),
			false,
		);

		assertEquals(
			isFailureAnd(failed, (a) => a.generation === 1),
			true,
		);
	});
	await t.step("the wrong kind never holds", () => {
		assertEquals(
			isSuccessAnd(failed, () => true),
			false,
		);

		assertEquals(
			isFailureAnd(succeeded, () => true),
			false,
		);
	});
});

Deno.test("an …And test on a narrowed event keeps its false branch", () => {
	// Given: an event already narrowed to success
	const event: BreakerEvent = success(closedCall);

	assert(isSuccess(event));

	// When: a failing predicate is tested on it
	const trialOnly = isSuccessAnd(event, (a) => a.through === "trial");

	// Then: it doesn't hold, and the false branch still holds the success
	assertEquals(trialOnly, false);
	if (!isSuccessAnd(event, (a) => a.through === "trial")) {
		assertType<IsExact<typeof event, never>>(false);

		assertEquals(union(event).through, "closed");
	}
});

Deno.test("isRelease narrows to the admission, and isReleaseAnd tests it", () => {
	// Given: a release of a trial, and an event of another kind
	const released: BreakerEvent = release({ through: "trial", generation: 3 });
	const other: BreakerEvent = probe();

	// When: each is tested, the admission by its predicate too
	const isTrialRelease = (event: BreakerEvent): boolean => {
		return isReleaseAnd(event, ({ through }) => through === "trial");
	};

	// Then: only the release passes, and its admission reads directly
	assert(isRelease(released));

	assertEquals(union(released), { through: "trial", generation: 3 });

	assertEquals(
		[isTrialRelease(released), isTrialRelease(other)],
		[true, false],
	);

	assertEquals(
		isReleaseAnd(release(closedCall), ({ through }) => through === "trial"),
		false,
	);
});

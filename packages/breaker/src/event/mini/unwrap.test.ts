/**
 * How the `BreakerEvent` unwraps read the admission of a `Success`,
 * `Failure` or `Release`: each gives its own variant's, and for another
 * kind panics (`expect…`, `unwrap…`) or falls back (`unwrap…Or`,
 * `unwrap…OrElse`).
 */

import { assertEquals, assertThrows } from "@std/assert";
import {
	type Admission,
	type BreakerEvent,
	Failure,
	Probe,
	Release,
	Success,
} from "./core.ts";
import {
	expectFailure,
	expectRelease,
	expectSuccess,
	unwrapFailure,
	unwrapFailureOr,
	unwrapFailureOrElse,
	unwrapRelease,
	unwrapReleaseOr,
	unwrapReleaseOrElse,
	unwrapSuccess,
	unwrapSuccessOr,
	unwrapSuccessOrElse,
} from "./unwrap.ts";

/** One variant's unwraps, and how to build an event of that variant. */
interface Unwraps {
	readonly kind: string;
	readonly build: (admitted: Admission) => BreakerEvent;
	readonly expect: (self: BreakerEvent, message: string) => Admission;
	readonly unwrap: (self: BreakerEvent) => Admission;
	readonly unwrapOr: (self: BreakerEvent, fallback: Admission) => Admission;
	readonly unwrapOrElse: (
		self: BreakerEvent,
		fallback: (other: BreakerEvent) => Admission,
	) => Admission;
}

/** The unwraps of every variant that holds an admission. */
const UNWRAPS: readonly Unwraps[] = [
	{
		kind: "Success",
		build: Success,
		expect: expectSuccess,
		unwrap: unwrapSuccess,
		unwrapOr: unwrapSuccessOr,
		unwrapOrElse: unwrapSuccessOrElse,
	},
	{
		kind: "Failure",
		build: Failure,
		expect: expectFailure,
		unwrap: unwrapFailure,
		unwrapOr: unwrapFailureOr,
		unwrapOrElse: unwrapFailureOrElse,
	},
	{
		kind: "Release",
		build: Release,
		expect: expectRelease,
		unwrap: unwrapRelease,
		unwrapOr: unwrapReleaseOr,
		unwrapOrElse: unwrapReleaseOrElse,
	},
];

Deno.test("each variant's unwraps return its admission, or panic or fall back otherwise", async (t) => {
	/** A trial's admission, at generation 5. */
	const TRIAL = { through: "trial", generation: 5 } as const;

	/** The admission to fall back to. */
	const FALLBACK = { through: "closed", generation: 0 } as const;

	for (const {
		kind,
		build,
		expect,
		unwrap,
		unwrapOr,
		unwrapOrElse,
	} of UNWRAPS) {
		await t.step(kind, () => {
			// Given: an event of this variant, and a probe
			const held = build(TRIAL);
			const other = Probe();

			// When: each is unwrapped as this variant
			const expectation = `must be ${kind}`;

			// Then: the variant gives its admission; the probe panics or falls back
			assertEquals(
				[
					expect(held, expectation),
					unwrap(held),
					unwrapOr(held, FALLBACK),
					unwrapOrElse(held, () => FALLBACK),
				],
				[TRIAL, TRIAL, TRIAL, TRIAL],
				`every ${kind} unwrap should give the variant's own admission`,
			);

			assertThrows(
				() => expect(other, expectation),
				Error,
				expectation,
				`expect${kind} on a probe should panic with the expectation`,
			);

			assertThrows(
				() => unwrap(other),
				Error,
				`BreakerEvent unwrap${kind} failed!`,
				`unwrap${kind} on a probe should panic`,
			);

			assertEquals(
				unwrapOr(other, FALLBACK),
				FALLBACK,
				`unwrap${kind}Or should fall back on a probe`,
			);

			assertEquals(
				unwrapOrElse(other, (event) => {
					assertEquals(
						event,
						other,
						"the fallback should be given the event it replaces",
					);
					return FALLBACK;
				}),
				FALLBACK,
				`unwrap${kind}OrElse should fall back on a probe`,
			);
		});
	}
});

Deno.test("one variant's unwrap panics on another variant that holds an admission", () => {
	/** A trial's admission, at generation 4. */
	const TRIAL = { through: "trial", generation: 4 } as const;

	// Given: a release of a trial
	const released = Release(TRIAL);

	// When: it is unwrapped as a success
	const unwrapping = (): Admission => unwrapSuccess(released);

	// Then: it panics, though a release holds an admission too
	assertThrows(
		unwrapping,
		Error,
		"BreakerEvent unwrapSuccess failed!",
		"unwrapSuccess should panic on a Release",
	);
});

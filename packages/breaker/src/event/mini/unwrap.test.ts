/**
 * How the `BreakerEvent` admission unwraps read a result's or a release's
 * admission: they give it, and for another kind panic (`expectAdmission`,
 * `unwrapAdmission`) or fall back (`unwrapAdmissionOr`,
 * `unwrapAdmissionOrElse`).
 */

import { assertEquals, assertThrows } from "@std/assert";
import { probe, release, success } from "./core.ts";
import {
	expectAdmission,
	unwrapAdmission,
	unwrapAdmissionOr,
	unwrapAdmissionOrElse,
} from "./unwrap.ts";

Deno.test("the Admission unwraps return its admission, or panic or fall back otherwise", async (t) => {
	/** A trial's admission, at generation 5. */
	const TRIAL = { through: "trial", generation: 5 } as const;

	// Given: a success or failure value and another
	const held = success(TRIAL);
	const other = probe();

	// When: each is unwrapped

	// Then: the success or failure value gives its admission; the other panics or falls back
	await t.step("expectAdmission and unwrapAdmission", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Admission";

		assertEquals(
			expectAdmission(held, EXPECTATION),
			TRIAL,
			"expectAdmission should give a success's admission",
		);

		assertEquals(
			unwrapAdmission(held),
			TRIAL,
			"unwrapAdmission should give a success's admission",
		);

		assertThrows(
			() => expectAdmission(other, EXPECTATION),
			Error,
			EXPECTATION,
			"expectAdmission on a probe should panic with the expectation",
		);

		assertThrows(
			() => unwrapAdmission(other),
			Error,
			"BreakerEvent unwrapAdmission failed!",
			"unwrapAdmission on a probe should panic",
		);
	});
	await t.step("unwrapAdmissionOr and unwrapAdmissionOrElse", () => {
		const fallback = { through: "closed", generation: 0 } as const;

		assertEquals(
			unwrapAdmissionOr(held, fallback),
			TRIAL,
			"unwrapAdmissionOr should give a success's own admission",
		);

		assertEquals(
			unwrapAdmissionOr(other, fallback),
			fallback,
			"unwrapAdmissionOr should fall back on a probe",
		);

		assertEquals(
			unwrapAdmissionOrElse(held, () => fallback),
			TRIAL,
			"unwrapAdmissionOrElse should give a success's own admission",
		);

		assertEquals(
			unwrapAdmissionOrElse(other, (value) => {
				assertEquals(
					value,
					other,
					"the fallback should be given the event it replaces",
				);
				return fallback;
			}),
			fallback,
			"unwrapAdmissionOrElse should fall back on a probe",
		);
	});
});

Deno.test("the Admission unwraps read a release's admission too", () => {
	/** A trial's admission, at generation 4, whose slot a release frees. */
	const RELEASED = { through: "trial", generation: 4 } as const;

	// Given: a release of a trial
	const released = release(RELEASED);

	// When: it is unwrapped
	const unwrapped = unwrapAdmission(released);

	// Then: it gives the admission it holds
	assertEquals(
		unwrapped,
		RELEASED,
		"unwrapAdmission should give a release's admission",
	);
});

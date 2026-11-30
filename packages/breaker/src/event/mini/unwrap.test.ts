import { assertEquals, assertThrows } from "@std/assert";
import { probe, release, success } from "./core.ts";
import {
	expectAdmission,
	unwrapAdmission,
	unwrapAdmissionOr,
	unwrapAdmissionOrElse,
} from "./unwrap.ts";

Deno.test("the Admission unwraps return its admission, or panic or fall back otherwise", async (t) => {
	// Given: a success or failure value and another
	const held = success({ through: "trial", generation: 5 });
	const other = probe();

	// When: each is unwrapped

	// Then: the success or failure value gives its admission; the other panics or falls back
	await t.step("expectAdmission and unwrapAdmission", () => {
		assertEquals(expectAdmission(held, "must be Admission"), {
			through: "trial",
			generation: 5,
		});

		assertEquals(unwrapAdmission(held), { through: "trial", generation: 5 });

		assertThrows(
			() => expectAdmission(other, "must be Admission"),
			Error,
			"must be Admission",
		);

		assertThrows(
			() => unwrapAdmission(other),
			Error,
			"BreakerEvent unwrapAdmission failed!",
		);
	});
	await t.step("unwrapAdmissionOr and unwrapAdmissionOrElse", () => {
		const fallback = { through: "closed", generation: 0 } as const;

		assertEquals(unwrapAdmissionOr(held, fallback), {
			through: "trial",
			generation: 5,
		});

		assertEquals(unwrapAdmissionOr(other, fallback), fallback);

		assertEquals(
			unwrapAdmissionOrElse(held, () => fallback),
			{ through: "trial", generation: 5 },
		);

		assertEquals(
			unwrapAdmissionOrElse(other, (value) => {
				assertEquals(value, other);
				return fallback;
			}),
			fallback,
		);
	});
});

Deno.test("the Admission unwraps read a release's admission too", () => {
	// Given: a release of a trial
	const released = release({ through: "trial", generation: 4 });

	// When: it is unwrapped
	const unwrapped = unwrapAdmission(released);

	// Then: it gives the admission it holds
	assertEquals(unwrapped, { through: "trial", generation: 4 });
});

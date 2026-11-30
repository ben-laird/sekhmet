import { assertEquals, assertFalse, assertStrictEquals } from "@std/assert";
import { Active, Inactive, type Latch } from "@/src/latch/mini/core.ts";
import * as TestSubject from "@/src/latch/mini/mutation.ts";
import { None, type Option, Some } from "@/src/option/mini/core.ts";

const active = (): Latch<number, string> => Active(1);
const inactive = (): Latch<number, string> => Inactive("off");

Deno.test("deactivate() turns Active into Inactive in place", async (t) => {
	await t.step("Active", () => {
		// Given: an Active latch
		/** The value the latch is deactivated with. */
		const DEACTIVATED_VALUE = "stopped";

		const latch = active();

		// When: deactivating it
		const subject = TestSubject.deactivate(latch, DEACTIVATED_VALUE);

		// Then: the same latch is now Inactive with the new value
		assertStrictEquals(
			subject,
			latch,
			"deactivate() should return the latch it switched",
		);

		assertEquals(
			latch,
			Inactive(DEACTIVATED_VALUE),
			"deactivate() should switch an Active latch to Inactive with the given value",
		);
	});

	await t.step("Inactive is left untouched", () => {
		// Given: an Inactive latch
		const latch = inactive();

		// When: deactivating it
		const subject = TestSubject.deactivate(latch, "stopped");

		// Then: its existing inactive value is kept
		assertStrictEquals(
			subject,
			latch,
			"deactivate() should return the latch it was given",
		);

		assertEquals(
			latch,
			Inactive("off"),
			"deactivate() should keep an Inactive latch's existing value",
		);
	});
});

Deno.test("deactivate() is idempotent", () => {
	// Given: an Active latch
	/** The value of the first deactivation, the one that sticks. */
	const FIRST_VALUE = "first";

	const latch = active();

	// When: deactivating twice with different values
	TestSubject.deactivate(latch, FIRST_VALUE);
	TestSubject.deactivate(latch, "second");

	// Then: the first deactivation sticks
	assertEquals(
		latch,
		Inactive(FIRST_VALUE),
		"a second deactivate() should not replace the first one's value",
	);
});

Deno.test("deactivateWith() derives the inactive value from the active one", async (t) => {
	await t.step("Active", () => {
		// Given: Active(3)
		const latch: Latch<number, string> = Active(3);

		// When: deactivating with a derivation
		const subject = TestSubject.deactivateWith(latch, (n) => `was ${n}`);

		// Then: the latch is Inactive with the derived value
		assertStrictEquals(
			subject,
			latch,
			"deactivateWith() should return the latch it switched",
		);

		assertEquals(
			latch,
			Inactive("was 3"),
			"deactivateWith() should switch to Inactive with the value derived from the active one",
		);
	});

	await t.step("Inactive never calls the derivation", () => {
		// Given: an Inactive latch and a tracking derivation
		const latch = inactive();
		let called = false;

		// When: deactivating with it
		TestSubject.deactivateWith(latch, () => {
			called = true;
			return "x";
		});

		// Then: nothing changes
		assertEquals(
			latch,
			Inactive("off"),
			"deactivateWith() should leave an Inactive latch unchanged",
		);

		assertFalse(
			called,
			"deactivateWith() should not call the derivation on Inactive",
		);
	});
});

Deno.test("deactivateIf() deactivates only on Some", async (t) => {
	const cases: [string, Option<string>, Latch<number, string>][] = [
		["Some", Some("stopped"), Inactive("stopped")],
		["None", None(), Active(1)],
	];

	for (const [label, option, expected] of cases) {
		await t.step(label, () => {
			// Given: an Active latch
			const latch = active();

			// When: conditionally deactivating
			const subject = TestSubject.deactivateIf(latch, option);

			// Then: it changes only for Some
			assertStrictEquals(
				subject,
				latch,
				`deactivateIf() with ${label} should return the latch it was given`,
			);

			assertEquals(
				latch,
				expected,
				`deactivateIf() with ${label} should deactivate only when given Some`,
			);
		});
	}
});

Deno.test("deactivateWhen() asks the active value whether to deactivate", async (t) => {
	const decide = (n: number): Option<string> => {
		if (n > 5) {
			return Some(`big ${n}`);
		}
		return None();
	};

	await t.step("decides Some", () => {
		// Given: Active(10)
		const latch: Latch<number, string> = Active(10);

		// When: deactivating when large
		TestSubject.deactivateWhen(latch, decide);

		// Then: it is Inactive
		assertEquals(
			latch,
			Inactive("big 10"),
			"deactivateWhen() should deactivate with the decision's Some value",
		);
	});

	await t.step("decides None", () => {
		// Given: Active(1)
		/** An active value the decision keeps Active. */
		const SMALL_VALUE = 1;

		const latch: Latch<number, string> = Active(SMALL_VALUE);

		// When: deactivating when large
		TestSubject.deactivateWhen(latch, decide);

		// Then: it stays Active
		assertEquals(
			latch,
			Active(SMALL_VALUE),
			"deactivateWhen() should keep the latch Active when the decision is None",
		);
	});

	await t.step("Inactive never consults the decision", () => {
		// Given: an Inactive latch and a tracking decision
		const latch = inactive();
		let called = false;

		// When: deactivating conditionally
		const subject = TestSubject.deactivateWhen(latch, () => {
			called = true;
			return Some("x");
		});

		// Then: nothing changes
		assertStrictEquals(
			subject,
			latch,
			"deactivateWhen() should return the latch it was given",
		);

		assertEquals(
			latch,
			Inactive("off"),
			"deactivateWhen() should leave an Inactive latch unchanged",
		);

		assertFalse(
			called,
			"deactivateWhen() should not consult the decision on Inactive",
		);
	});
});

Deno.test("deactivateReplace() sets Inactive and returns a copy of the prior state", async (t) => {
	for (const [label, make] of [
		["from Active", active],
		["from Inactive", inactive],
	] as const) {
		await t.step(label, () => {
			// Given: a latch and a snapshot of its state
			/** The inactive value the latch is replaced with. */
			const REPLACED_VALUE = "replaced";

			const latch = make();
			const before = make();

			// When: replacing with an inactive value
			const previous = TestSubject.deactivateReplace(latch, REPLACED_VALUE);

			// Then: the latch is Inactive, and the returned copy is the old state
			assertEquals(
				latch,
				Inactive(REPLACED_VALUE),
				`deactivateReplace() ${label} should leave the latch Inactive with the new value`,
			);

			assertEquals(
				previous,
				before,
				`deactivateReplace() ${label} should return the prior state`,
			);

			assertFalse(
				previous === latch,
				`deactivateReplace() ${label} should return a copy, not the latch itself`,
			);
		});
	}
});

Deno.test("activate() turns Inactive into Active in place", async (t) => {
	await t.step("Inactive", () => {
		// Given: an Inactive latch
		/** The value the latch is activated with. */
		const ACTIVATED_VALUE = 9;

		const latch = inactive();

		// When: activating it
		const subject = TestSubject.activate(latch, ACTIVATED_VALUE);

		// Then: the same latch is now Active
		assertStrictEquals(
			subject,
			latch,
			"activate() should return the latch it switched",
		);

		assertEquals(
			latch,
			Active(ACTIVATED_VALUE),
			"activate() should switch an Inactive latch to Active with the given value",
		);
	});

	await t.step("Active is left untouched", () => {
		// Given: an Active latch
		const latch = active();

		// When: activating it
		TestSubject.activate(latch, 9);

		// Then: its existing active value is kept
		assertEquals(
			latch,
			Active(1),
			"activate() should keep an Active latch's existing value",
		);
	});
});

Deno.test("activate() then deactivate() round-trips the variant", () => {
	// Given: an Inactive latch
	const latch = inactive();

	// When: activating then deactivating with the original value
	TestSubject.activate(latch, 5);
	TestSubject.deactivate(latch, "off");

	// Then: it is back where it started
	assertEquals(
		latch,
		inactive(),
		"activating then deactivating with the original value should restore the latch",
	);
});

Deno.test("activateWith() derives the active value from the inactive one", async (t) => {
	await t.step("Inactive", () => {
		// Given: Inactive("abc")
		const latch: Latch<number, string> = Inactive("abc");

		// When: activating with a derivation
		const subject = TestSubject.activateWith(latch, (s) => s.length);

		// Then: the latch is Active with the derived value
		assertStrictEquals(
			subject,
			latch,
			"activateWith() should return the latch it switched",
		);

		assertEquals(
			latch,
			Active(3),
			"activateWith() should switch to Active with the value derived from the inactive one",
		);
	});

	await t.step("Active never calls the derivation", () => {
		// Given: an Active latch and a tracking derivation
		const latch = active();
		let called = false;

		// When: activating with it
		TestSubject.activateWith(latch, () => {
			called = true;
			return 0;
		});

		// Then: nothing changes
		assertEquals(
			latch,
			Active(1),
			"activateWith() should leave an Active latch unchanged",
		);

		assertFalse(
			called,
			"activateWith() should not call the derivation on Active",
		);
	});
});

Deno.test("activateIf() activates only on Some", async (t) => {
	const cases: [string, Option<number>, Latch<number, string>][] = [
		["Some", Some(7), Active(7)],
		["None", None(), Inactive("off")],
	];

	for (const [label, option, expected] of cases) {
		await t.step(label, () => {
			// Given: an Inactive latch
			const latch = inactive();

			// When: conditionally activating
			const subject = TestSubject.activateIf(latch, option);

			// Then: it changes only for Some
			assertStrictEquals(
				subject,
				latch,
				`activateIf() with ${label} should return the latch it was given`,
			);

			assertEquals(
				latch,
				expected,
				`activateIf() with ${label} should activate only when given Some`,
			);
		});
	}
});

Deno.test("activateWhen() asks the inactive value whether to activate", async (t) => {
	const decide = (s: string): Option<number> => {
		if (s === "ready") {
			return Some(1);
		}
		return None();
	};

	await t.step("decides Some", () => {
		// Given: Inactive("ready")
		const latch: Latch<number, string> = Inactive("ready");

		// When: activating when ready
		TestSubject.activateWhen(latch, decide);

		// Then: it is Active
		assertEquals(
			latch,
			Active(1),
			"activateWhen() should activate with the decision's Some value",
		);
	});

	await t.step("decides None", () => {
		// Given: Inactive("waiting")
		/** An inactive value the decision keeps Inactive. */
		const WAITING_VALUE = "waiting";

		const latch: Latch<number, string> = Inactive(WAITING_VALUE);

		// When: activating when ready
		TestSubject.activateWhen(latch, decide);

		// Then: it stays Inactive
		assertEquals(
			latch,
			Inactive(WAITING_VALUE),
			"activateWhen() should keep the latch Inactive when the decision is None",
		);
	});

	await t.step("Active never consults the decision", () => {
		// Given: an Active latch and a tracking decision
		const latch = active();
		let called = false;

		// When: activating conditionally
		const subject = TestSubject.activateWhen(latch, () => {
			called = true;
			return Some(2);
		});

		// Then: nothing changes
		assertStrictEquals(
			subject,
			latch,
			"activateWhen() should return the latch it was given",
		);

		assertEquals(
			latch,
			Active(1),
			"activateWhen() should leave an Active latch unchanged",
		);

		assertFalse(
			called,
			"activateWhen() should not consult the decision on Active",
		);
	});
});

Deno.test("activateReplace() sets Active and returns a copy of the prior state", async (t) => {
	for (const [label, make] of [
		["from Active", active],
		["from Inactive", inactive],
	] as const) {
		await t.step(label, () => {
			// Given: a latch and a snapshot of its state
			/** The active value the latch is replaced with. */
			const REPLACED_VALUE = 42;

			const latch = make();
			const before = make();

			// When: replacing with an active value
			const previous = TestSubject.activateReplace(latch, REPLACED_VALUE);

			// Then: the latch is Active, and the returned copy is the old state
			assertEquals(
				latch,
				Active(REPLACED_VALUE),
				`activateReplace() ${label} should leave the latch Active with the new value`,
			);

			assertEquals(
				previous,
				before,
				`activateReplace() ${label} should return the prior state`,
			);

			assertFalse(
				previous === latch,
				`activateReplace() ${label} should return a copy, not the latch itself`,
			);
		});
	}
});

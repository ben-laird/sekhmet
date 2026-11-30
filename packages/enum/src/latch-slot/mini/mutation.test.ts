/** Switching a latch slot: what each function returns and leaves behind. */

import {
	assertEquals,
	assertFalse,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { Active, Inactive, type Latch } from "@/src/latch/mini/mod.ts";
import { None, type Option, Some } from "@/src/option/mini/mod.ts";
import { type LatchSlot, latchSlot, state } from "./mod.ts";
import * as TestSubject from "./mutation.ts";

const active = (): LatchSlot<number, string> =>
	latchSlot<number, string>(Active(1));
const inactive = (): LatchSlot<number, string> =>
	latchSlot<number, string>(Inactive("off"));

Deno.test("deactivate() switches an Active slot to Inactive", async (t) => {
	await t.step("Active", () => {
		// Given: an Active slot
		/** The value the slot is deactivated with. */
		const DEACTIVATED_VALUE = "stopped";

		const slot = active();

		// When: deactivating it
		const subject = TestSubject.deactivate(slot, DEACTIVATED_VALUE);

		// Then: the same slot is now Inactive with the new value
		assertStrictEquals(
			subject,
			slot,
			"deactivate() should return the slot it switched",
		);

		assertEquals(
			state(slot),
			Inactive(DEACTIVATED_VALUE),
			"deactivate() should switch an Active slot to Inactive with the given value",
		);
	});

	await t.step("Inactive is left untouched", () => {
		// Given: an Inactive slot
		const slot = inactive();

		// When: deactivating it
		const subject = TestSubject.deactivate(slot, "stopped");

		// Then: its existing inactive value is kept
		assertStrictEquals(
			subject,
			slot,
			"deactivate() should return the slot it was given",
		);

		assertEquals(
			state(slot),
			Inactive("off"),
			"deactivate() should keep an Inactive slot's existing value",
		);
	});
});

Deno.test("deactivate() is idempotent", () => {
	// Given: an Active slot
	/** The value of the first deactivation, the one that sticks. */
	const FIRST_VALUE = "first";

	const slot = active();

	// When: deactivating twice with different values
	TestSubject.deactivate(slot, FIRST_VALUE);
	TestSubject.deactivate(slot, "second");

	// Then: the first deactivation sticks
	assertEquals(
		state(slot),
		Inactive(FIRST_VALUE),
		"a second deactivate() should not replace the first one's value",
	);
});

Deno.test("deactivateWith() derives the inactive value from the active one", async (t) => {
	await t.step("Active", () => {
		// Given: Active(3)
		const slot = latchSlot<number, string>(Active(3));

		// When: deactivating with a derivation
		const subject = TestSubject.deactivateWith(slot, (n) => `was ${n}`);

		// Then: the slot is Inactive with the derived value
		assertStrictEquals(
			subject,
			slot,
			"deactivateWith() should return the slot it switched",
		);

		assertEquals(
			state(slot),
			Inactive("was 3"),
			"deactivateWith() should switch to Inactive with the value derived from the active one",
		);
	});

	await t.step("Inactive never calls the derivation", () => {
		// Given: an Inactive slot and a tracking derivation
		const slot = inactive();
		let called = false;

		// When: deactivating with it
		TestSubject.deactivateWith(slot, () => {
			called = true;
			return "x";
		});

		// Then: nothing changes
		assertEquals(
			state(slot),
			Inactive("off"),
			"deactivateWith() should leave an Inactive slot unchanged",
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
			// Given: an Active slot
			const slot = active();

			// When: conditionally deactivating
			const subject = TestSubject.deactivateIf(slot, option);

			// Then: it changes only for Some
			assertStrictEquals(
				subject,
				slot,
				`deactivateIf() with ${label} should return the slot it was given`,
			);

			assertEquals(
				state(slot),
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
		const slot = latchSlot<number, string>(Active(10));

		// When: deactivating when large
		TestSubject.deactivateWhen(slot, decide);

		// Then: it is Inactive
		assertEquals(
			state(slot),
			Inactive("big 10"),
			"deactivateWhen() should deactivate with the decision's Some value",
		);
	});

	await t.step("decides None", () => {
		// Given: Active(1)
		/** An active value the decision keeps Active. */
		const SMALL_VALUE = 1;

		const slot = latchSlot<number, string>(Active(SMALL_VALUE));

		// When: deactivating when large
		TestSubject.deactivateWhen(slot, decide);

		// Then: it stays Active
		assertEquals(
			state(slot),
			Active(SMALL_VALUE),
			"deactivateWhen() should keep the slot Active when the decision is None",
		);
	});

	await t.step("Inactive never consults the decision", () => {
		// Given: an Inactive slot and a tracking decision
		const slot = inactive();
		let called = false;

		// When: deactivating conditionally
		const subject = TestSubject.deactivateWhen(slot, () => {
			called = true;
			return Some("x");
		});

		// Then: nothing changes
		assertStrictEquals(
			subject,
			slot,
			"deactivateWhen() should return the slot it was given",
		);

		assertEquals(
			state(slot),
			Inactive("off"),
			"deactivateWhen() should leave an Inactive slot unchanged",
		);

		assertFalse(
			called,
			"deactivateWhen() should not consult the decision on Inactive",
		);
	});
});

Deno.test("deactivateReplace() sets Inactive and returns the prior state", async (t) => {
	for (const [label, make] of [
		["from Active", active],
		["from Inactive", inactive],
	] as const) {
		await t.step(label, () => {
			// Given: a slot and the snapshot it holds
			/** The inactive value the slot is replaced with. */
			const REPLACED_VALUE = "replaced";

			const slot = make();
			const before = state(slot);

			// When: replacing with an inactive value
			const previous = TestSubject.deactivateReplace(slot, REPLACED_VALUE);

			// Then: the slot is Inactive, and the old state is returned
			assertEquals(
				state(slot),
				Inactive(REPLACED_VALUE),
				`deactivateReplace() ${label} should leave the slot Inactive with the new value`,
			);

			assertStrictEquals(
				previous,
				before,
				`deactivateReplace() ${label} should return the prior state`,
			);
		});
	}
});

Deno.test("activate() switches an Inactive slot to Active", async (t) => {
	await t.step("Inactive", () => {
		// Given: an Inactive slot
		/** The value the slot is activated with. */
		const ACTIVATED_VALUE = 9;

		const slot = inactive();

		// When: activating it
		const subject = TestSubject.activate(slot, ACTIVATED_VALUE);

		// Then: the same slot is now Active
		assertStrictEquals(
			subject,
			slot,
			"activate() should return the slot it switched",
		);

		assertEquals(
			state(slot),
			Active(ACTIVATED_VALUE),
			"activate() should switch an Inactive slot to Active with the given value",
		);
	});

	await t.step("Active is left untouched", () => {
		// Given: an Active slot
		const slot = active();

		// When: activating it
		TestSubject.activate(slot, 9);

		// Then: its existing active value is kept
		assertEquals(
			state(slot),
			Active(1),
			"activate() should keep an Active slot's existing value",
		);
	});
});

Deno.test("activate() then deactivate() round-trips the variant", () => {
	// Given: an Inactive slot
	const slot = inactive();

	// When: activating then deactivating with the original value
	TestSubject.activate(slot, 5);
	TestSubject.deactivate(slot, "off");

	// Then: it is back where it started
	assertEquals(
		state(slot),
		state(inactive()),
		"activating then deactivating with the original value should restore the slot",
	);
});

Deno.test("activateWith() derives the active value from the inactive one", async (t) => {
	await t.step("Inactive", () => {
		// Given: Inactive("abc")
		const slot = latchSlot<number, string>(Inactive("abc"));

		// When: activating with a derivation
		const subject = TestSubject.activateWith(slot, (s) => s.length);

		// Then: the slot is Active with the derived value
		assertStrictEquals(
			subject,
			slot,
			"activateWith() should return the slot it switched",
		);

		assertEquals(
			state(slot),
			Active(3),
			"activateWith() should switch to Active with the value derived from the inactive one",
		);
	});

	await t.step("Active never calls the derivation", () => {
		// Given: an Active slot and a tracking derivation
		const slot = active();
		let called = false;

		// When: activating with it
		TestSubject.activateWith(slot, () => {
			called = true;
			return 0;
		});

		// Then: nothing changes
		assertEquals(
			state(slot),
			Active(1),
			"activateWith() should leave an Active slot unchanged",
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
			// Given: an Inactive slot
			const slot = inactive();

			// When: conditionally activating
			const subject = TestSubject.activateIf(slot, option);

			// Then: it changes only for Some
			assertStrictEquals(
				subject,
				slot,
				`activateIf() with ${label} should return the slot it was given`,
			);

			assertEquals(
				state(slot),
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
		const slot = latchSlot<number, string>(Inactive("ready"));

		// When: activating when ready
		TestSubject.activateWhen(slot, decide);

		// Then: it is Active
		assertEquals(
			state(slot),
			Active(1),
			"activateWhen() should activate with the decision's Some value",
		);
	});

	await t.step("decides None", () => {
		// Given: Inactive("waiting")
		/** An inactive value the decision keeps Inactive. */
		const WAITING_VALUE = "waiting";

		const slot = latchSlot<number, string>(Inactive(WAITING_VALUE));

		// When: activating when ready
		TestSubject.activateWhen(slot, decide);

		// Then: it stays Inactive
		assertEquals(
			state(slot),
			Inactive(WAITING_VALUE),
			"activateWhen() should keep the slot Inactive when the decision is None",
		);
	});

	await t.step("Active never consults the decision", () => {
		// Given: an Active slot and a tracking decision
		const slot = active();
		let called = false;

		// When: activating conditionally
		const subject = TestSubject.activateWhen(slot, () => {
			called = true;
			return Some(2);
		});

		// Then: nothing changes
		assertStrictEquals(
			subject,
			slot,
			"activateWhen() should return the slot it was given",
		);

		assertEquals(
			state(slot),
			Active(1),
			"activateWhen() should leave an Active slot unchanged",
		);

		assertFalse(
			called,
			"activateWhen() should not consult the decision on Active",
		);
	});
});

Deno.test("activateReplace() sets Active and returns the prior state", async (t) => {
	for (const [label, make] of [
		["from Active", active],
		["from Inactive", inactive],
	] as const) {
		await t.step(label, () => {
			// Given: a slot and the snapshot it holds
			/** The active value the slot is replaced with. */
			const REPLACED_VALUE = 42;

			const slot = make();
			const before = state(slot);

			// When: replacing with an active value
			const previous = TestSubject.activateReplace(slot, REPLACED_VALUE);

			// Then: the slot is Active, and the old state is returned
			assertEquals(
				state(slot),
				Active(REPLACED_VALUE),
				`activateReplace() ${label} should leave the slot Active with the new value`,
			);

			assertStrictEquals(
				previous,
				before,
				`activateReplace() ${label} should return the prior state`,
			);
		});
	}
});

Deno.test("a callback that throws leaves the slot unchanged", async (t) => {
	/** What each callback throws with. */
	const MESSAGE = "no value";

	const fail = (): never => {
		throw new Error(MESSAGE);
	};
	const cases = [
		{
			name: "deactivateWith()",
			make: active,
			call: (slot: LatchSlot<number, string>) =>
				TestSubject.deactivateWith(slot, fail),
		},
		{
			name: "deactivateWhen()",
			make: active,
			call: (slot: LatchSlot<number, string>) =>
				TestSubject.deactivateWhen(slot, fail),
		},
		{
			name: "activateWith()",
			make: inactive,
			call: (slot: LatchSlot<number, string>) =>
				TestSubject.activateWith(slot, fail),
		},
		{
			name: "activateWhen()",
			make: inactive,
			call: (slot: LatchSlot<number, string>) =>
				TestSubject.activateWhen(slot, fail),
		},
	];

	for (const { name, make, call } of cases) {
		await t.step(name, () => {
			// Given: a slot the function would switch
			const slot = make();
			const held = state(slot);

			// When: its callback throws
			const thrower = () => call(slot);

			// Then: the throw propagates and the slot holds what it did
			assertThrows(
				thrower,
				Error,
				MESSAGE,
				`${name} should let the throw propagate`,
			);

			assertStrictEquals(
				state(slot),
				held,
				`${name} should leave the slot's latch in place`,
			);
		});
	}
});

Deno.test("a With callback that switches the slot loses to the outer write", async (t) => {
	await t.step("deactivateWith()", () => {
		// Given: an active slot
		/** The value the callback returns. */
		const OUTER = "outer";

		const slot = active();

		// When: the callback deactivates the slot before returning
		TestSubject.deactivateWith(slot, () => {
			TestSubject.deactivate(slot, "inner");
			return OUTER;
		});

		// Then: the slot holds the returned value
		assertEquals(
			state(slot),
			Inactive(OUTER),
			"deactivateWith() should replace what its callback wrote",
		);
	});

	await t.step("activateWith()", () => {
		// Given: an inactive slot
		/** The value the callback returns. */
		const OUTER = 1;

		const slot = inactive();

		// When: the callback activates the slot before returning
		TestSubject.activateWith(slot, () => {
			TestSubject.activate(slot, 2);
			return OUTER;
		});

		// Then: the slot holds the returned value
		assertEquals(
			state(slot),
			Active(OUTER),
			"activateWith() should replace what its callback wrote",
		);
	});
});

Deno.test("a When callback that switches the slot wins over the outer write", async (t) => {
	await t.step("deactivateWhen()", () => {
		// Given: an active slot
		/** The value the callback deactivates with. */
		const INNER = "inner";

		const slot = active();

		// When: the callback deactivates the slot before deciding
		TestSubject.deactivateWhen(slot, () => {
			TestSubject.deactivate(slot, INNER);
			return Some("outer");
		});

		// Then: the slot was inactive by then, so the decision changes nothing
		assertEquals(
			state(slot),
			Inactive(INNER),
			"deactivateWhen() should leave an already inactive slot as it is",
		);
	});

	await t.step("activateWhen()", () => {
		// Given: an inactive slot
		/** The value the callback activates with. */
		const INNER = 2;

		const slot = inactive();

		// When: the callback activates the slot before deciding
		TestSubject.activateWhen(slot, () => {
			TestSubject.activate(slot, INNER);
			return Some(1);
		});

		// Then: the slot was active by then, so the decision changes nothing
		assertEquals(
			state(slot),
			Active(INNER),
			"activateWhen() should leave an already active slot as it is",
		);
	});
});

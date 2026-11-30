import { assert, assertEquals, assertFalse, unreachable } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { match, union } from "@/src/core/mini/exit.ts";
import { Active, Inactive, type Latch } from "@/src/latch/mini/core.ts";
import * as TestSubject from "@/src/latch/mini/predicates.ts";

Deno.test("isActive() and isInactive() are complementary", async (t) => {
	const cases: [string, Latch<number, string>, boolean][] = [
		["Active", Active(1), true],
		["Inactive", Inactive("off"), false],
	];

	for (const [label, latch, expectActive] of cases) {
		await t.step(label, () => {
			// Given: a latch of a known variant

			// When: checking both predicates
			const active = TestSubject.isActive(latch);
			const inactive = TestSubject.isInactive(latch);

			// Then: exactly one holds
			assertEquals(
				active,
				expectActive,
				`isActive() should hold only for the Active latch (${label})`,
			);

			assertEquals(
				inactive,
				!expectActive,
				`isInactive() should hold only for the Inactive latch (${label})`,
			);
		});
	}
});

Deno.test("isActiveAnd() requires Active and a passing predicate", async (t) => {
	await t.step("Active and passes", () => {
		// Given: Active(10)

		// When: checking with a passing predicate
		const subject = TestSubject.isActiveAnd(Active(10), (n) => n > 5);

		// Then: true
		assert(
			subject,
			"isActiveAnd() should hold for an Active latch whose value passes",
		);
	});

	await t.step("Active and fails", () => {
		// Given: Active(1)

		// When: checking with a failing predicate
		const subject = TestSubject.isActiveAnd(Active(1), (n) => n > 5);

		// Then: false
		assertFalse(
			subject,
			"isActiveAnd() should not hold for an Active latch whose value fails",
		);
	});

	await t.step("Inactive never calls the predicate", () => {
		// Given: an Inactive latch and a tracking predicate
		const latch: Latch<number, string> = Inactive("off");
		let called = false;

		// When: checking it
		const subject = TestSubject.isActiveAnd(latch, () => {
			called = true;
			return true;
		});

		// Then: false without consulting the predicate
		assertFalse(subject, "isActiveAnd() should not hold for an Inactive latch");

		assertFalse(
			called,
			"isActiveAnd() should not call the predicate on Inactive",
		);
	});
});

Deno.test("isInactiveAnd() requires Inactive and a passing predicate", async (t) => {
	await t.step("Inactive and passes", () => {
		// Given: Inactive("timeout")
		/** The inactive value the predicate accepts. */
		const ACCEPTED = "timeout";

		// When: checking with a passing predicate
		const subject = TestSubject.isInactiveAnd(
			Inactive(ACCEPTED),
			(s) => s === ACCEPTED,
		);

		// Then: true
		assert(
			subject,
			"isInactiveAnd() should hold for an Inactive latch whose value passes",
		);
	});

	await t.step("Inactive and fails", () => {
		// Given: Inactive("other")
		/** The inactive value the predicate accepts. */
		const ACCEPTED = "timeout";

		// When: checking with the same predicate
		const subject = TestSubject.isInactiveAnd(
			Inactive("other"),
			(s) => s === ACCEPTED,
		);

		// Then: false
		assertFalse(
			subject,
			"isInactiveAnd() should not hold for an Inactive latch whose value fails",
		);
	});

	await t.step("Active never calls the predicate", () => {
		// Given: an Active latch and a tracking predicate
		const latch: Latch<number, string> = Active(1);
		let called = false;

		// When: checking it
		const subject = TestSubject.isInactiveAnd(latch, () => {
			called = true;
			return true;
		});

		// Then: false without consulting the predicate
		assertFalse(subject, "isInactiveAnd() should not hold for an Active latch");

		assertFalse(
			called,
			"isInactiveAnd() should not call the predicate on Active",
		);
	});
});

Deno.test("isActive() narrows to the Active variant and to Latch<A, never>", async (t) => {
	await t.step("a match after the guard needs only the Active arm", () => {
		// Given: a Latch typed as either variant
		/** The value the latch holds while Active. */
		const ACTIVE_VALUE = 42;

		const latch: Latch<number, string> = Active(ACTIVE_VALUE);

		// When: guarding it with isActive()
		if (TestSubject.isActive(latch)) {
			// Then: only the Active arm is required, and the payload is exactly A
			const value = union(latch);
			assertType<IsExact<typeof value, number>>(true);

			assertEquals(
				match(latch)({ Active: (n) => n + 1 }),
				ACTIVE_VALUE + 1,
				"a guarded latch should match on its Active arm alone",
			);
		} else {
			unreachable("isActive() should hold for an Active latch");
		}
	});

	await t.step("an unguarded match needs the Inactive arm too", () => {
		// Given: a Latch typed as either variant
		/** The value the latch holds while Active. */
		const ACTIVE_VALUE = 42;

		const latch: Latch<number, string> = Active(ACTIVE_VALUE);

		// When: matching it with only an Active arm
		// @ts-expect-error: the Inactive arm is missing
		const value = match(latch)({ Active: (n: number) => n });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			ACTIVE_VALUE,
			"the rejected match should still run its Active arm at runtime",
		);
	});

	await t.step("the guarded latch fits a Latch with any inactive type", () => {
		// Given: a Latch typed as either variant
		/** The value the latch holds while Active. */
		const ACTIVE_VALUE = 42;

		const latch: Latch<number, string> = Active(ACTIVE_VALUE);

		// When: guarding it with isActive()
		if (TestSubject.isActive(latch)) {
			// Then: it is assignable to a Latch with an unrelated inactive type
			const other: Latch<number, boolean> = latch;

			assertEquals(
				other,
				Active(ACTIVE_VALUE),
				"the reassigned latch should be the same Active latch",
			);
		} else {
			unreachable("isActive() should hold for an Active latch");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a Latch typed as either variant
		const latch: Latch<number, string> = Inactive("paused");

		// When: the guard fails
		if (TestSubject.isActive(latch)) {
			unreachable("isActive() should not hold for an Inactive latch");
		} else {
			// Then: the latch keeps its declared type
			assertType<IsExact<typeof latch, Latch<number, string>>>(true);
		}
	});
});

Deno.test("isActiveAnd() narrows to Active and the value to the guarded type", async (t) => {
	await t.step("a type-guard predicate narrows the active value", () => {
		// Given: a Latch whose active value may be a string or a number
		/** The numeric value the latch holds while Active. */
		const ACTIVE_VALUE = 42;

		const latch: Latch<string | number, boolean> = Active(ACTIVE_VALUE);

		// When: guarding it with a guard for numbers
		if (
			TestSubject.isActiveAnd(latch, (v): v is number => typeof v === "number")
		) {
			// Then: only the Active arm is required, and the value is a number
			const value = union(latch);
			assertType<IsExact<typeof value, number>>(true);

			assertEquals(
				match(latch)({ Active: (n) => n + 1 }),
				ACTIVE_VALUE + 1,
				"a guarded latch should match on its Active arm alone",
			);
		} else {
			unreachable("the number guard should pass for an Active number");
		}
	});

	await t.step("a boolean predicate keeps the active value type", () => {
		// Given: a Latch whose active value may be a string or a number
		const latch: Latch<string | number, boolean> = Active(42);

		// When: guarding it with a boolean predicate
		if (TestSubject.isActiveAnd(latch, (v) => v !== "")) {
			// Then: the value type is unchanged
			const value = union(latch);
			assertType<IsExact<typeof value, string | number>>(true);
		} else {
			unreachable("the predicate should pass for a non-empty active value");
		}
	});

	await t.step("an unguarded match needs the Inactive arm too", () => {
		// Given: a Latch typed as either variant
		/** What the lone Active arm returns. */
		const ARM_RESULT = 0;

		const latch: Latch<string | number, boolean> = Active(42);

		// When: matching it with only an Active arm
		// @ts-expect-error: the Inactive arm is missing
		const value = match(latch)({ Active: () => ARM_RESULT });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			ARM_RESULT,
			"the rejected match should still run its Active arm at runtime",
		);
	});

	await t.step("the guarded latch is a Latch<B, never>", () => {
		// Given: a Latch whose active value may be a string or a number
		/** The numeric value the latch holds while Active. */
		const ACTIVE_VALUE = 42;

		const latch: Latch<string | number, boolean> = Active(ACTIVE_VALUE);

		// When: guarding it with a guard for numbers
		if (
			TestSubject.isActiveAnd(latch, (v): v is number => typeof v === "number")
		) {
			// Then: it fits a Latch of the guarded value and any inactive type
			const narrowed: Latch<number, string> = latch;

			assertEquals(
				narrowed,
				Active(ACTIVE_VALUE),
				"the narrowed latch should be the same Active latch",
			);
		} else {
			unreachable("the number guard should pass for an Active number");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a Latch holding a string
		const latch: Latch<string | number, boolean> = Active("on");

		// When: the numeric guard fails
		if (
			TestSubject.isActiveAnd(latch, (v): v is number => typeof v === "number")
		) {
			unreachable("the number guard should fail for an Active string");
		} else {
			// Then: the latch keeps its declared type
			assertType<IsExact<typeof latch, Latch<string | number, boolean>>>(true);
		}
	});
});

Deno.test("isInactive() narrows to the Inactive variant and to Latch<never, I>", async (t) => {
	await t.step("a match after the guard needs only the Inactive arm", () => {
		// Given: a Latch typed as either variant
		/** The value the latch holds while Inactive. */
		const INACTIVE_VALUE = "paused";

		const latch: Latch<number, string> = Inactive(INACTIVE_VALUE);

		// When: guarding it with isInactive()
		if (TestSubject.isInactive(latch)) {
			// Then: only the Inactive arm is required, and the payload is exactly I
			const value = union(latch);
			assertType<IsExact<typeof value, string>>(true);

			assertEquals(
				match(latch)({ Inactive: (s) => s.length }),
				INACTIVE_VALUE.length,
				"a guarded latch should match on its Inactive arm alone",
			);
		} else {
			unreachable("isInactive() should hold for an Inactive latch");
		}
	});

	await t.step("an unguarded match needs the Active arm too", () => {
		// Given: a Latch typed as either variant
		/** The value the latch holds while Inactive. */
		const INACTIVE_VALUE = "paused";

		const latch: Latch<number, string> = Inactive(INACTIVE_VALUE);

		// When: matching it with only an Inactive arm
		// @ts-expect-error: the Active arm is missing
		const value = match(latch)({ Inactive: (s: string) => s.length });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			INACTIVE_VALUE.length,
			"the rejected match should still run its Inactive arm at runtime",
		);
	});

	await t.step("the guarded latch fits a Latch with any active type", () => {
		// Given: a Latch typed as either variant
		/** The value the latch holds while Inactive. */
		const INACTIVE_VALUE = "paused";

		const latch: Latch<number, string> = Inactive(INACTIVE_VALUE);

		// When: guarding it with isInactive()
		if (TestSubject.isInactive(latch)) {
			// Then: it is assignable to a Latch with an unrelated active type
			const other: Latch<boolean, string> = latch;

			assertEquals(
				other,
				Inactive(INACTIVE_VALUE),
				"the reassigned latch should be the same Inactive latch",
			);
		} else {
			unreachable("isInactive() should hold for an Inactive latch");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a Latch typed as either variant
		const latch: Latch<number, string> = Active(42);

		// When: the guard fails
		if (TestSubject.isInactive(latch)) {
			unreachable("isInactive() should not hold for an Active latch");
		} else {
			// Then: the latch keeps its declared type
			assertType<IsExact<typeof latch, Latch<number, string>>>(true);
		}
	});
});

Deno.test("isInactiveAnd() narrows to Inactive and the value to the guarded type", async (t) => {
	await t.step("a type-guard predicate narrows the inactive value", () => {
		// Given: a Latch whose inactive value may be a string or a number
		/** The string value the latch holds while Inactive. */
		const INACTIVE_VALUE = "paused";

		const latch: Latch<boolean, string | number> = Inactive(INACTIVE_VALUE);

		// When: guarding it with a guard for strings
		if (
			TestSubject.isInactiveAnd(
				latch,
				(v): v is string => typeof v === "string",
			)
		) {
			// Then: only the Inactive arm is required, and the value is a string
			const value = union(latch);
			assertType<IsExact<typeof value, string>>(true);

			assertEquals(
				match(latch)({ Inactive: (s) => s.length }),
				INACTIVE_VALUE.length,
				"a guarded latch should match on its Inactive arm alone",
			);
		} else {
			unreachable("the string guard should pass for an Inactive string");
		}
	});

	await t.step("a boolean predicate keeps the inactive value type", () => {
		// Given: a Latch whose inactive value may be a string or a number
		const latch: Latch<boolean, string | number> = Inactive("paused");

		// When: guarding it with a boolean predicate
		if (TestSubject.isInactiveAnd(latch, (v) => v !== "")) {
			// Then: the value type is unchanged
			const value = union(latch);
			assertType<IsExact<typeof value, string | number>>(true);
		} else {
			unreachable("the predicate should pass for a non-empty inactive value");
		}
	});

	await t.step("an unguarded match needs the Active arm too", () => {
		// Given: a Latch typed as either variant
		/** What the lone Inactive arm returns. */
		const ARM_RESULT = 0;

		const latch: Latch<boolean, string | number> = Inactive("paused");

		// When: matching it with only an Inactive arm
		// @ts-expect-error: the Active arm is missing
		const value = match(latch)({ Inactive: () => ARM_RESULT });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			ARM_RESULT,
			"the rejected match should still run its Inactive arm at runtime",
		);
	});

	await t.step("the guarded latch is a Latch<never, J>", () => {
		// Given: a Latch whose inactive value may be a string or a number
		/** The string value the latch holds while Inactive. */
		const INACTIVE_VALUE = "paused";

		const latch: Latch<boolean, string | number> = Inactive(INACTIVE_VALUE);

		// When: guarding it with a guard for strings
		if (
			TestSubject.isInactiveAnd(
				latch,
				(v): v is string => typeof v === "string",
			)
		) {
			// Then: it fits a Latch of any active type and the guarded value
			const narrowed: Latch<number, string> = latch;

			assertEquals(
				narrowed,
				Inactive(INACTIVE_VALUE),
				"the narrowed latch should be the same Inactive latch",
			);
		} else {
			unreachable("the string guard should pass for an Inactive string");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a Latch holding a number
		const latch: Latch<boolean, string | number> = Inactive(7);

		// When: the string guard fails
		if (
			TestSubject.isInactiveAnd(
				latch,
				(v): v is string => typeof v === "string",
			)
		) {
			unreachable("the string guard should fail for an Inactive number");
		} else {
			// Then: the latch keeps its declared type
			assertType<IsExact<typeof latch, Latch<boolean, string | number>>>(true);
		}
	});
});

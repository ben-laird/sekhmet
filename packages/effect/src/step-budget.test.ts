/** A step budget is a positive integer, or `Infinity` for no limit. */

import { Panic } from "@sekhmet/panic";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { requireStepBudget } from "./step-budget.ts";

Deno.test("requireStepBudget accepts a positive integer or Infinity", async (t) => {
	// Given: every kind of budget the rule allows
	/** Accepted budgets. */
	const ACCEPTED_BUDGETS: readonly number[] = [
		1,
		2,
		Number.MAX_SAFE_INTEGER,
		Number.MAX_VALUE,
		Number.POSITIVE_INFINITY,
	];

	for (const stepBudget of ACCEPTED_BUDGETS) {
		await t.step(String(stepBudget), () => {
			// When: it is checked

			// Then: it passes
			assertEquals(
				requireStepBudget({ owner: "fiber", stepBudget }),
				undefined,
				"a valid budget should pass",
			);
		});
	}
});

Deno.test("requireStepBudget panics on every other number", async (t) => {
	// Given: every kind of budget the rule refuses
	/** Refused budgets. */
	const REFUSED_BUDGETS: readonly number[] = [
		0,
		-0,
		-1,
		0.5,
		2.5,
		-0.5,
		Number.NEGATIVE_INFINITY,
		Number.NaN,
	];

	for (const stepBudget of REFUSED_BUDGETS) {
		await t.step(Object.is(stepBudget, -0) ? "-0" : String(stepBudget), () => {
			// When: it is checked
			const panic = assertThrows(
				() => requireStepBudget({ owner: "fiber", stepBudget }),
				Panic,
				"a fiber's stepBudget must be a positive integer or Infinity",
				"an invalid budget should panic",
			);

			// Then: the panic names the mistake and carries the budget
			assertEquals(
				panic.name,
				"Panic (InvalidStepBudget)",
				"the panic should be named after the bad budget",
			);

			assertStrictEquals(
				panic.cause,
				stepBudget,
				"the panic's cause should be the budget",
			);
		});
	}
});

Deno.test("requireStepBudget's message says whose budget it is", () => {
	// Given: a scheduler's bad budget
	/** The refused budget. */
	const STEP_BUDGET = 0;

	// When: it is checked

	// Then: the panic names the scheduler and the value
	assertThrows(
		() => requireStepBudget({ owner: "scheduler", stepBudget: STEP_BUDGET }),
		Panic,
		`a scheduler's stepBudget must be a positive integer or Infinity, got ${STEP_BUDGET}`,
		"the message should name the owner and the value",
	);
});

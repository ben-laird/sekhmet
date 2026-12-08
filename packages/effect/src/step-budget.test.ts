/** A step budget is a positive integer, or `Infinity` for no limit. */

import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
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

			// Then: the panic is named after its issue, which holds the owner and the budget
			assertEquals(
				panic.name,
				"Panic (effect/InvalidStepBudget)",
				"the panic should be named after the issue's code",
			);

			const cause = readIssue(panic.cause);

			assert(cause !== undefined, "the panic's cause should be an issue");

			assertEquals(
				cause.code(),
				"effect/InvalidStepBudget",
				"the issue's code should say the budget is invalid",
			);

			assertEquals(
				cause.message(),
				"A step budget must be a positive integer or Infinity.",
				"the issue's message should state the rule, with no values",
			);

			assertEquals(
				cause.value(),
				{ owner: "fiber", stepBudget },
				"the issue should hold whose budget it is and the budget",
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

Deno.test("requireStepBudget still panics on a hostile budget from untyped code", () => {
	// Given: a budget whose every trap and conversion throws
	/** What each trap throws. */
	const TRAP_FAILURE = "trap";

	const hostile: unknown = new Proxy(
		{},
		{
			get: () => {
				throw new Error(TRAP_FAILURE);
			},
			has: () => {
				throw new Error(TRAP_FAILURE);
			},
			getPrototypeOf: () => {
				throw new Error(TRAP_FAILURE);
			},
		},
	);

	// When: it is checked, as untyped code would pass it
	const panic = assertThrows(
		() => {
			Reflect.apply(requireStepBudget, undefined, [
				{ owner: "scheduler", stepBudget: hostile },
			]);
		},
		Panic,
		"a scheduler's stepBudget must be a positive integer or Infinity, got an unreadable object",
		"a hostile budget should still give the panic, described without reading it",
	);

	// Then: it is the same issue, holding the value given
	const cause = readIssue(panic.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		cause.code(),
		"effect/InvalidStepBudget",
		"the issue's code should say the budget is invalid",
	);

	const info = cause.value();

	assert(
		typeof info === "object" && info !== null && "stepBudget" in info,
		"the issue's value should hold the budget",
	);

	assertStrictEquals(
		info.stepBudget,
		hostile,
		"the issue should hold the very value given",
	);
});

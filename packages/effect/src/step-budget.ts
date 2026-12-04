/**
 * The rule a step budget follows, for a scheduler's turns and a fiber's alike.
 *
 * @module
 */

import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";

/** Whose step budget it is: a scheduler's turns, or a fiber's. */
type StepBudgetOwner = "scheduler" | "fiber";

/** The facts of an `effect/InvalidStepBudget` issue. */
interface InvalidStepBudgetInfo {
	/** Whose budget it is */
	readonly owner: StepBudgetOwner;
	/** The budget given, which is neither a positive integer nor `Infinity` */
	readonly stepBudget: number;
}

/**
 * Panics with an `effect/InvalidStepBudget` issue unless `stepBudget` is a
 * positive integer, or `Infinity` for no limit.
 *
 * @param options - The budget, and whose it is, for the message
 * @throws {Panic} `Panic (effect/InvalidStepBudget)`, whose message names the
 *   owner and the budget, and whose cause is an issue of code
 *   `effect/InvalidStepBudget` with the value `{ owner, stepBudget }`
 */
export function requireStepBudget({
	owner,
	stepBudget,
}: {
	readonly owner: StepBudgetOwner;
	readonly stepBudget: number;
}): void {
	if (stepBudget === Number.POSITIVE_INFINITY) return;
	if (Number.isInteger(stepBudget) && stepBudget >= 1) return;

	const info: InvalidStepBudgetInfo = { owner, stepBudget };

	raiseToPanic(
		issue({
			code: "effect/InvalidStepBudget",
			message: "A step budget must be a positive integer or Infinity.",
			value: info,
		}),
		{
			message: `a ${owner}'s stepBudget must be a positive integer or Infinity, got ${describeBudget(stepBudget)}`,
		},
	);
}

/**
 * Names a refused budget. Untyped code can pass anything, so only a number
 * is shown; anything else is named by its type, which reads nothing of it.
 */
function describeBudget(stepBudget: unknown): string {
	if (typeof stepBudget === "number") return String(stepBudget);

	return `a value of type ${typeof stepBudget}`;
}

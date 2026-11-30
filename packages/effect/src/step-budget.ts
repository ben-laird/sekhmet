/**
 * The rule a step budget follows, for a scheduler's turns and a fiber's alike.
 *
 * @module
 */

import { panic } from "@sekhmet/panic/mini/core";

/**
 * Panics with `InvalidStepBudget` unless `stepBudget` is a positive integer,
 * or `Infinity` for no limit.
 *
 * @param options - The budget, and whose it is, for the message
 */
export function requireStepBudget({
	owner,
	stepBudget,
}: {
	readonly owner: "scheduler" | "fiber";
	readonly stepBudget: number;
}): void {
	if (stepBudget === Number.POSITIVE_INFINITY) return;

	if (!Number.isInteger(stepBudget) || stepBudget < 1) {
		panic({
			name: "InvalidStepBudget",
			message: `a ${owner}'s stepBudget must be a positive integer or Infinity, got ${stepBudget}`,
			cause: stepBudget,
		});
	}
}

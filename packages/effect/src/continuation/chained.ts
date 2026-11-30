/**
 * Running a `Chained` continuation one step at a time, for a fiber.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { Err } from "@sekhmet/enum/result/mini";
import type { EffectOutput } from "../effect/mini/effect.ts";
import { ExceptionOccurred } from "../effect-error/mini/core.ts";
import {
	Async,
	Chained,
	type ChainedContinuation,
	type ChainedSteps,
	type Continuation,
	Deferred,
	Ready,
} from "./mini/core.ts";

/**
 * Runs the first of two chained steps, the next still waiting for its result.
 *
 * @template T - The continuation value type
 * @param open - Opens the two steps
 * @returns What is left to run
 */
export function runFirstStep<T>(open: ChainedContinuation<T>): Continuation<T> {
	// Opening runs nothing, so opening twice doesn't run the first step twice.
	const run = open((steps) => () => chainStep(steps));
	return run();
}

/**
 * Runs a step and chains the next one to its output. What it throws becomes an
 * ExceptionOccurred result that the next step sees, and so does an output that
 * isn't a continuation.
 */
function chainStep<S, F, T>({
	firstStep,
	nextStep,
}: ChainedSteps<S, F, T>): Continuation<T> {
	try {
		return chainOutput({ output: firstStep(), nextStep });
	} catch (exception: unknown) {
		return chainOutput({ output: raised(exception), nextStep });
	}
}

/**
 * Chains the next step to the first one's latest output, running neither. The
 * chain of waiting steps is the fiber's stack, so stepping its top makes the
 * same few calls however deep it is.
 */
function chainOutput<S, F, T>({
	output,
	nextStep,
}: {
	output: EffectOutput<S, F>;
	nextStep: ChainedSteps<S, F, T>["nextStep"];
}): Continuation<T> {
	return match(output)({
		// Pop: the next step runs in a step of its own, so a first step that
		// cancelled this fiber never reaches it.
		Ready: (result) => Deferred(() => nextStep(result)),

		Async: (asyncFn) => {
			return Async((resolve) => {
				let resolved = false;
				try {
					return asyncFn((continuation) => {
						resolved = true;
						resolve(chainStep({ firstStep: () => continuation, nextStep }));
					});
				} catch (exception: unknown) {
					// A throw after resolving is a bug in the effect: rethrow so the
					// fiber panics, exactly as it would for the unwrapped effect.
					if (resolved) throw exception;
					resolve(chainOutput({ output: raised(exception), nextStep }));
				}
			});
		},

		Deferred: (firstStep) => Chained({ firstStep, nextStep }),

		// Push: run (run (work) then f) then g becomes run work, then (f, then g).
		Chained: (open) => {
			return open((inner) => {
				return Chained({
					firstStep: inner.firstStep,
					nextStep: (result) => {
						return chainStep({
							firstStep: () => inner.nextStep(result),
							nextStep,
						});
					},
				});
			});
		},
	});
}

/**
 * The output of a step that threw the given exception.
 */
function raised(exception: unknown): EffectOutput<never, never> {
	return Ready(Err(ExceptionOccurred(exception)));
}

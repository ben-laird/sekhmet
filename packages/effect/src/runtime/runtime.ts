/**
 * Runtime execution environment for effects.
 *
 * @module
 */

import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import type { Effect } from "@/src/effect/mini/mod.ts";
import { fork } from "@/src/execution/execution.ts";
import type { Fiber } from "@/src/fiber/mini/mod.ts";
import type { Scheduler } from "@/src/scheduler/mod.ts";
import { requireStepBudget } from "@/src/step-budget.ts";

/**
 * Configuration for fiber execution.
 */
export interface FiberConfig {
	/**
	 * Maximum number of steps to execute before yielding to the scheduler:
	 * a positive integer, or `Infinity` for no limit. After this budget is
	 * exhausted, the fiber reschedules itself.
	 *
	 * The {@linkcode Runtime} constructor panics on any other number.
	 *
	 * @default 1024
	 */
	readonly stepBudget: number;
}

/**
 * Configuration for the runtime execution environment.
 */
export interface RuntimeConfig {
	/**
	 * The scheduler that manages fiber execution turns.
	 */
	readonly scheduler: Scheduler;
	/**
	 * Optional fiber execution configuration. Defaults to a step budget of 1024.
	 */
	readonly fiberConfig?: FiberConfig | undefined;
}

/**
 * Parameters for the Runtime struct.
 *
 * @template I - Input type for effects
 */
export interface RuntimeParams<I> {
	/**
	 * The input value that will be provided to effects when they run.
	 */
	input: I;
	/**
	 * The runtime configuration including scheduler and fiber settings.
	 */
	readonly config: RuntimeConfig;
}

/**
 * A Runtime provides the execution environment for effects.
 * It holds the input value that effects receive when they start.
 *
 * @template I - Input type for effects
 */
export class Runtime<I> extends Struct<RuntimeParams<I>> {
	/**
	 * Creates a runtime from an input and a configuration.
	 *
	 * Panics unless `config.fiberConfig.stepBudget`, when given, is a
	 * positive integer or `Infinity`.
	 *
	 * @param params - The input and configuration
	 * @throws {Panic} `Panic (effect/InvalidStepBudget)` for any other budget,
	 *   whose cause is an `effect/InvalidStepBudget` issue with the value
	 *   `{ owner: "fiber", stepBudget }`
	 */
	constructor(params: RuntimeParams<I>) {
		super(params);

		const stepBudget = params.config.fiberConfig?.stepBudget;
		if (stepBudget !== undefined) {
			requireStepBudget({ owner: "fiber", stepBudget });
		}
	}

	/**
	 * Creates an execution context from this runtime's configuration.
	 */
	createContext(): ExecutionContext {
		return new ExecutionContext({ config: getStructParams(this).config });
	}
}

/**
 * Parameters for the ExecutionContext struct.
 */
export interface ExecutionContextParams {
	/**
	 * The runtime configuration for this execution context.
	 */
	readonly config: RuntimeConfig;
}

/**
 * Holds the runtime configuration for a single fiber execution turn.
 */
export class ExecutionContext extends Struct<ExecutionContextParams> {
	/**
	 * Forks an effect into a new fiber with the given input, sharing this context's runtime configuration.
	 *
	 * @template I - Input type
	 * @template T - Success value type
	 * @template E - Error type
	 * @param effect - The effect to execute
	 * @param input - The input value for the effect
	 * @returns A new fiber running the effect
	 */
	fork<I, T, E>(effect: Effect<I, T, E>, input: I): Fiber<I, T, E> {
		const runtime = new Runtime({
			input,
			config: getStructParams(this).config,
		});

		return fork(runtime, effect);
	}
}

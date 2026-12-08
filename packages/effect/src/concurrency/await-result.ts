/**
 * Waiting for a fiber's result from an effect, shared by the mini `joinEffect`
 * and the main one, so both take the same steps. Not part of the API.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { Async, Ready } from "../continuation/mini/core.ts";
import type { EffectOutput } from "../effect/mini/effect.ts";
import { Failed } from "../effect-error/mini/core.ts";

/**
 * The step that waits for the result `join` hands its callback, and succeeds
 * with its value or fails with its error. `join` is called when the step runs.
 *
 * @template T - Success value type
 * @template X - The error the result holds, and the effect's typed error
 * @param join - Joins a fiber, in mini or in main
 * @returns The waiting step
 */
export function awaitResult<T, X>(
	join: (finalizer: (result: Result<T, X>) => void) => void,
): EffectOutput<T, X> {
	return Async((resolve) => {
		join((result) => {
			match(result)({
				Ok: (value) => resolve(Ready(Ok(value))),
				Err: (error) => resolve(Ready(Err(Failed(error)))),
			});
		});
	});
}

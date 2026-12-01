/**
 * Operations that change the input an effect is run with.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import { Deferred } from "../../continuation/mini/core.ts";
import { Effect } from "./effect.ts";

/**
 * Adapts an effect to another input: `adapt` turns the new input into the one
 * the effect reads. Use it to run an effect that reads a little on a runtime
 * that holds a lot, or to supply part of a record and leave the rest to the
 * runtime.
 *
 * `adapt` runs each time the effect does, as it starts, and not before. If it
 * throws, the exception is captured as `ExceptionOccurred`, and the effect
 * doesn't run.
 *
 * @template I - The input the effect reads
 * @template T - Success value type
 * @template E - Error type
 * @template U - The input the adapted effect reads
 * @param self - The effect to adapt
 * @param adapt - Turns the new input into the one the effect reads
 * @returns An effect that reads the new input
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Effect, mapInput } from "@sekhmet/effect/effect/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const greet = new Effect<string, string, never>((name) =>
 *   Ready(Ok(`hello, ${name}`))
 * );
 * const greetUser = mapInput(greet, (user: { readonly name: string }) => user.name);
 *
 * const runtime = new Runtime({
 *   input: { name: "Ada" },
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, greetUser), (result) => results.push(result));
 * assertEquals(results, [Ok("hello, Ada")]);
 * ```
 */
export function mapInput<I, T, E, U>(
	self: Effect<I, T, E>,
	adapt: (input: U) => I,
): Effect<U, T, E> {
	return new Effect((input, ctx) => {
		// Deferred, so that however many are nested, none calls into the next.
		return Deferred(() => getStructParams(self)(adapt(input), ctx));
	});
}

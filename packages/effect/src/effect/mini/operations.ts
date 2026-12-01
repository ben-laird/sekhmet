/**
 * Operations for composing and transforming effects.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { Err, Ok } from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { Chained, Ready } from "../../continuation/mini/core.ts";
import { ExceptionOccurred, Failed } from "../../effect-error/mini/core.ts";
import type { ExecutionContext } from "../../runtime/runtime.ts";
import {
	Effect,
	type EffectOutput,
	type EffectResult,
	Failure,
} from "./effect.ts";

/**
 * Internal helper: creates a new Effect that chains the handler to the result of `self`, or to what it throws.
 * The handler receives both the result and the input; functions that don't need input can ignore it.
 * The fiber runs it in a step of its own, and a throw from it becomes an ExceptionOccurred result.
 */
function transformEffect<I, T, E, U, F>(
	self: Effect<I, T, E>,
	handleReady: (
		result: EffectResult<T, E>,
		input: I,
		ctx: ExecutionContext,
	) => EffectOutput<U, F>,
): Effect<I, U, F> {
	return new Effect((input, ctx) => {
		return Chained({
			firstStep: () => getStructParams(self)(input, ctx),
			nextStep: (result) => handleReady(result, input, ctx),
		});
	});
}

/**
 * Maps the success value of an effect using the provided function.
 *
 * @template I - Input type
 * @template T - Original success type
 * @template E - Error type
 * @template U - New success type
 * @param self - The effect to map
 * @param mapping - Function to transform the success value
 * @returns A new effect with the mapped success value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success, map } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const doubled = map(Success(5), (x) => x * 2);
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, doubled), (result) => results.push(result));
 * assertEquals(results, [Ok(10)]);
 * ```
 */
export function map<I, T, E, U>(
	self: Effect<I, T, E>,
	mapping: (value: T) => U,
): Effect<I, U, E> {
	return transformEffect(self, (result) => {
		return match(result)({
			Ok: (value) => Ready(Ok(mapping(value))),
			Err: (error) => Ready(Err(error)),
		});
	});
}

/**
 * Maps the success value of an effect, or returns a default value on failure.
 * Exceptions are not caught and propagate as `ExceptionOccurred`.
 *
 * @template I - Input type
 * @template T - Original success type
 * @template E - Error type
 * @template U - New success type
 * @param self - The effect to map
 * @param defaultValue - Value to use when the effect fails
 * @param mapping - Function to transform the success value
 * @returns A new effect that always succeeds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failure, mapOr } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const safe = mapOr(Failure(404), 0, (x: number) => x * 2);
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, safe), (result) => results.push(result));
 * assertEquals(results, [Ok(0)]);
 * ```
 */
export function mapOr<I, T, E, U>(
	self: Effect<I, T, E>,
	defaultValue: U,
	mapping: (value: T) => U,
): Effect<I, U, never> {
	return transformEffect(self, (result) => {
		return match(result)({
			Ok: (value) => Ready(Ok(mapping(value))),
			Err: (effectError) => {
				return match(effectError)({
					Failed: () => Ready(Ok(defaultValue)),
					ExceptionOccurred: (exception) => {
						return Ready(Err(ExceptionOccurred(exception)));
					},
				});
			},
		});
	});
}

/**
 * A pair of handlers for matching both arms of a {@linkcode Result}.
 * Used with {@linkcode mapOrElse} to exhaustively handle success and failure.
 *
 * @template T - Success value type
 * @template E - Error value type
 * @template U - Output type produced by both arms
 */
export interface ResultArms<T, E, U> {
	/**
	 * Handler for the `Ok` variant, receiving the success value.
	 */
	Ok: (value: T) => U;
	/**
	 * Handler for the `Err` variant, receiving the typed error value.
	 */
	Err: (error: E) => U;
}

/**
 * Maps both the success and failure arms of an effect using a pair of handlers.
 * Exceptions still propagate as `ExceptionOccurred` and are not passed to `Err`.
 *
 * @template I - Input type
 * @template T - Original success type
 * @template E - Original error type
 * @template U - Output type produced by both arms
 * @param self - The effect to map
 * @param arms - Handlers for `Ok` and `Err` variants
 * @returns A new effect that always succeeds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failure, mapOrElse } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const message = mapOrElse(Failure("timeout"), {
 *   Ok: (value: number) => `success: ${value}`,
 *   Err: (error) => `failed: ${error}`,
 * });
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, message), (result) => results.push(result));
 * assertEquals(results, [Ok("failed: timeout")]);
 * ```
 */
export function mapOrElse<I, T, E, U>(
	self: Effect<I, T, E>,
	arms: ResultArms<T, E, U>,
): Effect<I, U, never> {
	return transformEffect(self, (result) => {
		return match(result)({
			Ok: (value) => Ready(Ok(arms.Ok(value))),
			Err: (effectError) => {
				return match(effectError)({
					Failed: (error) => Ready(Ok(arms.Err(error))),
					ExceptionOccurred: (exception) => {
						return Ready(Err(ExceptionOccurred(exception)));
					},
				});
			},
		});
	});
}

/**
 * Maps the error value of an effect using the provided function.
 *
 * @template I - Input type
 * @template T - Success type
 * @template E - Original error type
 * @template F - New error type
 * @param self - The effect to map
 * @param mapping - Function to transform the error value
 * @returns A new effect with the mapped error value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failure, mapError } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Failed } from "@sekhmet/effect/fiber-error/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Err } from "@sekhmet/enum/result/mini";
 *
 * const withCode = mapError(Failure("boom"), (message) => ({ code: 500, message }));
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, withCode), (result) => results.push(result));
 * assertEquals(results, [Err(Failed({ code: 500, message: "boom" }))]);
 * ```
 */
export function mapError<I, T, E, F>(
	self: Effect<I, T, E>,
	mapping: (error: E) => F,
): Effect<I, T, F> {
	return transformEffect(self, (result) => {
		return match(result)({
			Ok: (value) => Ready(Ok(value)),
			Err: (effectError) => {
				return match(effectError)({
					Failed: (err) => Ready(Err(Failed(mapping(err)))),
					ExceptionOccurred: (exception) => {
						return Ready(Err(ExceptionOccurred(exception)));
					},
				});
			},
		});
	});
}

/**
 * Runs a side-effecting inspector on the success value without altering the effect.
 * If the inspector throws, the exception is captured as `ExceptionOccurred`.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 * @param self - The effect to inspect
 * @param inspector - Function called with the success value for side effects
 * @returns The original effect, unchanged
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success, inspect } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 *
 * const seen: number[] = [];
 * const logged = inspect(Success(7), (value) => seen.push(value));
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * fork(runtime, logged);
 * assertEquals(seen, [7]);
 * ```
 */
export function inspect<I, T, E>(
	self: Effect<I, T, E>,
	inspector: (value: T) => void,
): Effect<I, T, E> {
	return transformEffect(self, (result) => {
		return match(result)({
			Ok: (value) => {
				inspector(value);

				return Ready(Ok(value));
			},
			Err: (effectError) => Ready(Err(effectError)),
		});
	});
}

/**
 * Runs a side-effecting inspector on the typed error value without altering the effect.
 * Only called for `Failed` errors, not for `ExceptionOccurred`.
 * If the inspector throws, the exception is captured as `ExceptionOccurred`.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 * @param self - The effect to inspect
 * @param inspector - Function called with the typed error value for side effects
 * @returns The original effect, unchanged
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failure, inspectError } from "@sekhmet/effect/effect/mini";
 * import { fork } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 *
 * const seen: string[] = [];
 * const logged = inspectError(Failure("boom"), (error) => seen.push(error));
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * fork(runtime, logged);
 * assertEquals(seen, ["boom"]);
 * ```
 */
export function inspectError<I, T, E>(
	self: Effect<I, T, E>,
	inspector: (error: E) => void,
): Effect<I, T, E> {
	return transformEffect(self, (result) => {
		return match(result)({
			Ok: (value) => Ready(Ok(value)),
			Err: (effectError) => {
				return match(effectError)({
					Failed: (error) => {
						inspector(error);

						return Ready(Err(Failed(error)));
					},
					ExceptionOccurred: (exception) => {
						return Ready(Err(ExceptionOccurred(exception)));
					},
				});
			},
		});
	});
}

/**
 * Runs a side-effecting inspector on an `ExceptionOccurred` error without altering the effect.
 * Only called for unhandled exceptions, not for typed `Failed` errors.
 * If the inspector throws, the new exception replaces the original.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 * @param self - The effect to inspect
 * @param inspector - Function called with the thrown exception for side effects
 * @returns The original effect, unchanged
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success, inspectException, map } from "@sekhmet/effect/effect/mini";
 * import { fork } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 *
 * const seen: unknown[] = [];
 * const boom = new Error("boom");
 * const throwing = map(Success(1), (): number => {
 *   throw boom;
 * });
 * const logged = inspectException(throwing, (exception) => seen.push(exception));
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * fork(runtime, logged);
 * assertEquals(seen, [boom]);
 * ```
 */
export function inspectException<I, T, E>(
	self: Effect<I, T, E>,
	inspector: (exception: unknown) => void,
): Effect<I, T, E> {
	return transformEffect(self, (result) => {
		return match(result)({
			Ok: (value) => Ready(Ok(value)),
			Err: (effectError) => {
				return match(effectError)({
					Failed: (error) => Ready(Err(Failed(error))),
					ExceptionOccurred: (exception) => {
						inspector(exception);

						return Ready(Err(ExceptionOccurred(exception)));
					},
				});
			},
		});
	});
}

/**
 * Sequences two effects, passing the success value of the first as input to the second.
 *
 * @template I - Initial input type
 * @template T - First effect success type (becomes input to second)
 * @template E - Error type
 * @template U - Second effect success type
 * @param self - The first effect
 * @param nextStep - The second effect that receives the first's output
 * @returns A new effect combining both operations
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Effect, and } from "@sekhmet/effect/effect/mini";
 * import { Ready } from "@sekhmet/effect/continuation";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const parse = new Effect<string, number, never>((text) => Ready(Ok(Number(text))));
 * const double = new Effect<number, number, never>((n) => Ready(Ok(n * 2)));
 * const parseAndDouble = and(parse, double);
 *
 * const runtime = new Runtime({
 *   input: "21",
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, parseAndDouble), (result) => results.push(result));
 * assertEquals(results, [Ok(42)]);
 * ```
 */
export function and<I, T, E, U>(
	self: Effect<I, T, E>,
	nextStep: Effect<T, U, E>,
): Effect<I, U, E> {
	return transformEffect(self, (result, _input, ctx) => {
		return match(result)({
			Ok: (value) => getStructParams(nextStep)(value, ctx),
			Err: (error) => Ready(Err(error)),
		});
	});
}

/**
 * Sequences two effects where the second effect depends on the success value of the first.
 * Similar to `and`, but the second effect is computed dynamically from the first's result.
 *
 * @template I - Input type
 * @template T - First effect success type
 * @template E - Error type
 * @template U - Second effect success type
 * @param self - The first effect
 * @param nextStep - Function that creates the second effect from the first's success value
 * @returns A new effect combining both operations
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success, andThen } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const getUser = Success({ id: 1, name: "Ada" });
 * const getPosts = (userId: number) => Success([`post by ${userId}`]);
 * const posts = andThen(getUser, (user) => getPosts(user.id));
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, posts), (result) => results.push(result));
 * assertEquals(results, [Ok(["post by 1"])]);
 * ```
 */
export function andThen<I, T, E, U>(
	self: Effect<I, T, E>,
	nextStep: (value: T) => Effect<I, U, E>,
): Effect<I, U, E> {
	return transformEffect(self, (result, input, ctx) => {
		return match(result)({
			Ok: (value) => {
				return getStructParams(nextStep(value))(input, ctx);
			},
			Err: (error) => Ready(Err(error)),
		});
	});
}

/**
 * Provides a fallback effect that runs if the first effect fails.
 * The error value is passed as input to the fallback effect.
 *
 * @template I - Input type
 * @template T - Success type
 * @template E - First effect error type (becomes input to fallback)
 * @template F - Fallback effect error type
 * @param self - The primary effect
 * @param fallbackStep - The fallback effect that receives the error
 * @returns A new effect that tries the primary and falls back on error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Effect, Failure, or } from "@sekhmet/effect/effect/mini";
 * import { Ready } from "@sekhmet/effect/continuation";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const fromCache = Failure("miss");
 * // The fallback receives the first effect's error as its input
 * const fromNetwork = new Effect<string, string, never>((reason) =>
 *   Ready(Ok(`fetched after ${reason}`))
 * );
 * const withFallback = or(fromCache, fromNetwork);
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, withFallback), (result) => results.push(result));
 * assertEquals(results, [Ok("fetched after miss")]);
 * ```
 */
export function or<I, T, E, F>(
	self: Effect<I, T, E>,
	fallbackStep: Effect<E, T, F>,
): Effect<I, T, F> {
	return transformEffect(self, (result, _input, ctx) => {
		return match(result)({
			Ok: (value) => Ready(Ok(value)),
			Err: (effectError) => {
				return match(effectError)({
					Failed: (error) => {
						return getStructParams(fallbackStep)(error, ctx);
					},
					ExceptionOccurred: (exception) => {
						return Ready(Err(ExceptionOccurred(exception)));
					},
				});
			},
		});
	});
}

/**
 * Provides a fallback effect that runs if the first effect fails.
 * Similar to `or`, but the fallback effect is computed dynamically from the error.
 *
 * @template I - Input type
 * @template T - Success type
 * @template E - First effect error type
 * @template F - Fallback effect error type
 * @param self - The primary effect
 * @param fallbackStep - Function that creates the fallback effect from the error
 * @returns A new effect that tries the primary and falls back on error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failure, Success, orElse } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const fetchData = Failure({ retryAfter: 30 });
 * const withFallback = orElse(fetchData, (error) =>
 *   Success(`retry in ${error.retryAfter}s`)
 * );
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, withFallback), (result) => results.push(result));
 * assertEquals(results, [Ok("retry in 30s")]);
 * ```
 */
export function orElse<I, T, E, F>(
	self: Effect<I, T, E>,
	fallbackStep: (error: E) => Effect<I, T, F>,
): Effect<I, T, F> {
	return transformEffect(self, (result, input, ctx) => {
		return match(result)({
			Ok: (value) => Ready(Ok(value)),
			Err: (effectError) => {
				return match(effectError)({
					Failed: (error) => {
						return getStructParams(fallbackStep(error))(input, ctx);
					},
					ExceptionOccurred: (exception) => {
						return Ready(Err(ExceptionOccurred(exception)));
					},
				});
			},
		});
	});
}

/**
 * Runs an effect on the success value for what it does, and keeps the value.
 * The effect form of `inspect`, for a side effect that is itself an
 * effect, such as writing to a log: what follows waits for it.
 *
 * It reads the same input as `self`, and what it succeeds with is dropped. If it
 * fails, the whole fails with its error: to carry on instead, recover it
 * (`orElse`, `mapOr`). If it throws, the exception is captured as
 * `ExceptionOccurred`.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 * @param self - The effect to inspect
 * @param inspector - Makes the effect to run from the success value
 * @returns An effect that ends as `self` does, unless the inspector's fails
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Effect, inspectEffect } from "@sekhmet/effect/effect/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * interface Logger {
 *   readonly write: (line: string) => void;
 * }
 * const load = new Effect<Logger, number, never>(() => Ready(Ok(7)));
 * const log = (line: string) =>
 *   new Effect<Logger, void, never>(({ write }) => Ready(Ok(write(line))));
 * const loaded = inspectEffect(load, (id) => log(`loaded ${id}`));
 *
 * const lines: string[] = [];
 * const runtime = new Runtime({
 *   input: { write: (line: string) => void lines.push(line) },
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, loaded), (result) => results.push(result));
 * assertEquals(lines, ["loaded 7"]);
 * assertEquals(results, [Ok(7)]);
 * ```
 */
export function inspectEffect<I, T, E>(
	self: Effect<I, T, E>,
	inspector: (value: T) => Effect<I, unknown, E>,
): Effect<I, T, E> {
	return andThen(self, (value) => map(inspector(value), () => value));
}

/**
 * Runs an effect on the typed error for what it does, and keeps the error. The
 * effect form of `inspectError`: only called for `Failed` errors, not
 * for `ExceptionOccurred`.
 *
 * It reads the same input as `self`, and what it succeeds with is dropped. If it
 * fails, its error replaces the one it inspects: to keep that, recover the
 * inspector's (`orElse`, `mapOr`). If it throws, the exception is captured as
 * `ExceptionOccurred`.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 * @param self - The effect to inspect
 * @param inspector - Makes the effect to run from the typed error
 * @returns An effect that ends as `self` does, unless the inspector's fails
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Effect, Failure, inspectErrorEffect } from "@sekhmet/effect/effect/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Failed } from "@sekhmet/effect/fiber-error/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Err, Ok } from "@sekhmet/enum/result/mini";
 *
 * const lines: string[] = [];
 * const log = (line: string) =>
 *   new Effect<unknown, number, string>(() => Ready(Ok(lines.push(line))));
 * const failing = inspectErrorEffect(Failure("offline"), (error) => log(error));
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, failing), (result) => results.push(result));
 * assertEquals(lines, ["offline"]);
 * assertEquals(results, [Err(Failed("offline"))]);
 * ```
 */
export function inspectErrorEffect<I, T, E>(
	self: Effect<I, T, E>,
	inspector: (error: E) => Effect<I, unknown, E>,
): Effect<I, T, E> {
	return orElse(self, (error) => {
		return andThen(inspector(error), () => Failure<T, E, I>(error));
	});
}

/**
 * Runs the effect that an effect succeeds with, on the same input. The same as
 * `andThen` with the identity, `andThen(self, (inner) => inner)`.
 *
 * @template I - Input type
 * @template T - Inner effect success type
 * @template E - Error type of both effects
 * @param self - The effect of an effect
 * @returns An effect that ends as the inner one does, or fails as the outer one
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success, flatten, map } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const fetchUser = (id: number) => Success(`user ${id}`);
 * const nested = map(Success(1), fetchUser);
 * const user = flatten(nested);
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, user), (result) => results.push(result));
 * assertEquals(results, [Ok("user 1")]);
 * ```
 */
export function flatten<I, T, E>(
	self: Effect<I, Effect<I, T, E>, E>,
): Effect<I, T, E> {
	return andThen(self, (inner) => inner);
}

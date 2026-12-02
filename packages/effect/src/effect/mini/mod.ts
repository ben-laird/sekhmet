/**
 * Tree-shakable mini exports for the effect module.
 *
 * @module
 */

export { zip } from "../../concurrency/concurrency.ts";
export type {
	EffectFn,
	EffectOutput,
	EffectResult,
} from "./effect.ts";
export { Effect, Failure, Success } from "./effect.ts";
export { ask, mapInput, provide } from "./input.ts";
export type { ResultArms } from "./operations.ts";
export {
	and,
	andThen,
	inspect,
	inspectError,
	inspectException,
	map,
	mapError,
	mapOr,
	mapOrElse,
	or,
	orElse,
} from "./operations.ts";

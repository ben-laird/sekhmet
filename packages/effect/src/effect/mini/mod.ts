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
export { mapInput, provide } from "./input.ts";
export type { ResultArms } from "./operations.ts";
export {
	and,
	andThen,
	flatten,
	inspect,
	inspectEffect,
	inspectError,
	inspectErrorEffect,
	inspectException,
	map,
	mapError,
	mapOr,
	mapOrElse,
	or,
	orElse,
} from "./operations.ts";

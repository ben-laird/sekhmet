/**
 * Testing a phase: `isAlive`, `isEnding` and `isEnded`, with an `…And` form for each, since each that holds a value.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import type { EndFailure, Phase, PhaseVariants } from "./core.ts";

/**
 * Checks whether a phase is `Alive`: the lifetime holds its value.
 *
 * Narrows the variant, so the value it holds can be read directly.
 *
 * @param self The phase to check
 * @returns Whether it is `Alive`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Alive, Ending, isAlive } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(isAlive(Alive(5432)), true);
 * assertEquals(isAlive(Ending("shutdown")), false);
 * ```
 */
export function isAlive<T, C>(
	self: Phase<T, C>,
): self is Enum<Isolate<PhaseVariants<T, C>, "Alive">> & Phase<T, C> {
	return isolate(self, "Alive");
}

/**
 * Checks whether a phase is `Alive` and the value it holds satisfies a
 * predicate.
 *
 * On a phase already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the phase as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The phase to check
 * @param predicate Tests the value it holds
 * @returns Whether it is `Alive` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Alive, isAliveAnd } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(isAliveAnd(Alive(5432), (value) => value === 5432), true);
 * ```
 */
export function isAliveAnd<T, C>(
	self: Enum<Isolate<PhaseVariants<T, C>, "Alive">> & Phase<T, C>,
	predicate: (value: T) => boolean,
): boolean;
/**
 * Checks whether a phase is `Alive` and the value it holds satisfies a
 * predicate, narrowing the variant when it is: the form for a phase not
 * yet narrowed to `Alive`.
 *
 * @param self The phase to check
 * @param predicate Tests the value it holds
 * @returns Whether it is `Alive` and the predicate holds
 */
export function isAliveAnd<T, C>(
	self: Phase<T, C>,
	predicate: (value: T) => boolean,
): self is Enum<Isolate<PhaseVariants<T, C>, "Alive">> & Phase<T, C>;
export function isAliveAnd<T, C>(
	self: Phase<T, C>,
	predicate: (value: T) => boolean,
): boolean {
	return isolateAnd(self, "Alive", predicate);
}

/**
 * Checks whether a phase is `Ending`: the lifetime's teardown is running.
 *
 * Narrows the variant, so the cause it is ending with can be read directly.
 *
 * @param self The phase to check
 * @returns Whether it is `Ending`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ended, Ending, isEnding } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(isEnding(Ending("shutdown")), true);
 * assertEquals(isEnding(Ended(Ok("done"))), false);
 * ```
 */
export function isEnding<T, C>(
	self: Phase<T, C>,
): self is Enum<Isolate<PhaseVariants<T, C>, "Ending">> & Phase<T, C> {
	return isolate(self, "Ending");
}

/**
 * Checks whether a phase is `Ending` and the cause it is ending with satisfies a
 * predicate.
 *
 * On a phase already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the phase as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The phase to check
 * @param predicate Tests the cause it is ending with
 * @returns Whether it is `Ending` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ending, isEndingAnd } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(isEndingAnd(Ending("shutdown"), (cause) => cause === "shutdown"), true);
 * ```
 */
export function isEndingAnd<T, C>(
	self: Enum<Isolate<PhaseVariants<T, C>, "Ending">> & Phase<T, C>,
	predicate: (cause: C) => boolean,
): boolean;
/**
 * Checks whether a phase is `Ending` and the cause it is ending with satisfies a
 * predicate, narrowing the variant when it is: the form for a phase not
 * yet narrowed to `Ending`.
 *
 * @param self The phase to check
 * @param predicate Tests the cause it is ending with
 * @returns Whether it is `Ending` and the predicate holds
 */
export function isEndingAnd<T, C>(
	self: Phase<T, C>,
	predicate: (cause: C) => boolean,
): self is Enum<Isolate<PhaseVariants<T, C>, "Ending">> & Phase<T, C>;
export function isEndingAnd<T, C>(
	self: Phase<T, C>,
	predicate: (cause: C) => boolean,
): boolean {
	return isolateAnd(self, "Ending", predicate);
}

/**
 * Checks whether a phase is `Ended`: the lifetime's teardown has finished.
 *
 * Narrows the variant, so the report its teardown ended with can be read directly.
 *
 * @param self The phase to check
 * @returns Whether it is `Ended`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Alive, Ended, isEnded } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(isEnded(Ended(Ok("done"))), true);
 * assertEquals(isEnded(Alive(5432)), false);
 * ```
 */
export function isEnded<T, C>(
	self: Phase<T, C>,
): self is Enum<Isolate<PhaseVariants<T, C>, "Ended">> & Phase<T, C> {
	return isolate(self, "Ended");
}

/**
 * Checks whether a phase is `Ended` and the report its teardown ended with satisfies a
 * predicate.
 *
 * On a phase already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the phase as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The phase to check
 * @param predicate Tests the report its teardown ended with
 * @returns Whether it is `Ended` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOk, Ok } from "@sekhmet/enum/result/mini";
 * import { Ended, isEndedAnd } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(isEndedAnd(Ended(Ok("done")), (report) => isOk(report)), true);
 * ```
 */
export function isEndedAnd<T, C>(
	self: Enum<Isolate<PhaseVariants<T, C>, "Ended">> & Phase<T, C>,
	predicate: (report: Result<C, EndFailure<C>>) => boolean,
): boolean;
/**
 * Checks whether a phase is `Ended` and the report its teardown ended with satisfies a
 * predicate, narrowing the variant when it is: the form for a phase not
 * yet narrowed to `Ended`.
 *
 * @param self The phase to check
 * @param predicate Tests the report its teardown ended with
 * @returns Whether it is `Ended` and the predicate holds
 */
export function isEndedAnd<T, C>(
	self: Phase<T, C>,
	predicate: (report: Result<C, EndFailure<C>>) => boolean,
): self is Enum<Isolate<PhaseVariants<T, C>, "Ended">> & Phase<T, C>;
export function isEndedAnd<T, C>(
	self: Phase<T, C>,
	predicate: (report: Result<C, EndFailure<C>>) => boolean,
): boolean {
	return isolateAnd(self, "Ended", predicate);
}

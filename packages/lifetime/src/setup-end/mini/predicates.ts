/**
 * Testing a setup end: `isEnded` and `isInitPanicked`, with an `…And` form for each, since each that holds a value.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Panic } from "@sekhmet/panic/mini";
import type { SetupEnd, SetupEndVariants } from "./core.ts";

/**
 * Checks whether a setup end is `Ended`: the resource's lifetime ended normally.
 *
 * Narrows the variant, so the cause the resource's lifetime ended with can be read directly.
 *
 * @param self The setup end to check
 * @returns Whether it is `Ended`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ended, InitPanicked, isEnded } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * assertEquals(isEnded(Ended("done")), true);
 * assertEquals(isEnded(InitPanicked(FAILURE)), false);
 * ```
 */
export function isEnded<C>(
	self: SetupEnd<C>,
): self is Enum<Isolate<SetupEndVariants<C>, "Ended">> & SetupEnd<C> {
	return isolate(self, "Ended");
}

/**
 * Checks whether a setup end is `Ended` and the cause the resource's lifetime ended with satisfies a
 * predicate.
 *
 * On a setup end already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the setup end as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The setup end to check
 * @param predicate Tests the cause the resource's lifetime ended with
 * @returns Whether it is `Ended` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ended, isEndedAnd } from "@sekhmet/lifetime/setup-end/mini";
 *
 * assertEquals(isEndedAnd(Ended("done"), (cause) => cause === "done"), true);
 * ```
 */
export function isEndedAnd<C>(
	self: Enum<Isolate<SetupEndVariants<C>, "Ended">> & SetupEnd<C>,
	predicate: (cause: C) => boolean,
): boolean;
/**
 * Checks whether a setup end is `Ended` and the cause the resource's lifetime ended with satisfies a
 * predicate, narrowing the variant when it is: the form for a setup end not
 * yet narrowed to `Ended`.
 *
 * @param self The setup end to check
 * @param predicate Tests the cause the resource's lifetime ended with
 * @returns Whether it is `Ended` and the predicate holds
 */
export function isEndedAnd<C>(
	self: SetupEnd<C>,
	predicate: (cause: C) => boolean,
): self is Enum<Isolate<SetupEndVariants<C>, "Ended">> & SetupEnd<C>;
export function isEndedAnd<C>(
	self: SetupEnd<C>,
	predicate: (cause: C) => boolean,
): boolean {
	return isolateAnd(self, "Ended", predicate);
}

/**
 * Checks whether a setup end is `InitPanicked`: `init` panicked before the resource existed.
 *
 * Narrows the variant, so the panic `init` panicked with can be read directly.
 *
 * @param self The setup end to check
 * @returns Whether it is `InitPanicked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ended, InitPanicked, isInitPanicked } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * assertEquals(isInitPanicked(InitPanicked(FAILURE)), true);
 * assertEquals(isInitPanicked(Ended("done")), false);
 * ```
 */
export function isInitPanicked<C>(
	self: SetupEnd<C>,
): self is Enum<Isolate<SetupEndVariants<C>, "InitPanicked">> & SetupEnd<C> {
	return isolate(self, "InitPanicked");
}

/**
 * Checks whether a setup end is `InitPanicked` and the panic `init` panicked with satisfies a
 * predicate.
 *
 * On a setup end already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the setup end as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The setup end to check
 * @param predicate Tests the panic `init` panicked with
 * @returns Whether it is `InitPanicked` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { InitPanicked, isInitPanickedAnd } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * assertEquals(isInitPanickedAnd(InitPanicked(FAILURE), (panic) => panic === FAILURE), true);
 * ```
 */
export function isInitPanickedAnd<C>(
	self: Enum<Isolate<SetupEndVariants<C>, "InitPanicked">> & SetupEnd<C>,
	predicate: (panic: Panic<unknown>) => boolean,
): boolean;
/**
 * Checks whether a setup end is `InitPanicked` and the panic `init` panicked with satisfies a
 * predicate, narrowing the variant when it is: the form for a setup end not
 * yet narrowed to `InitPanicked`.
 *
 * @param self The setup end to check
 * @param predicate Tests the panic `init` panicked with
 * @returns Whether it is `InitPanicked` and the predicate holds
 */
export function isInitPanickedAnd<C>(
	self: SetupEnd<C>,
	predicate: (panic: Panic<unknown>) => boolean,
): self is Enum<Isolate<SetupEndVariants<C>, "InitPanicked">> & SetupEnd<C>;
export function isInitPanickedAnd<C>(
	self: SetupEnd<C>,
	predicate: (panic: Panic<unknown>) => boolean,
): boolean {
	return isolateAnd(self, "InitPanicked", predicate);
}

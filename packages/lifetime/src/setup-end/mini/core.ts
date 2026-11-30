/**
 * Why a resource's setup was torn down, as a mini enum: the
 * {@linkcode SetupEnd} class and its `Ended` and `InitPanicked`
 * constructors. A resource hands its `init` a setup lifetime ending with the
 * main `SetupEnd`, generated from this one.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { Panic } from "@sekhmet/panic/mini";

/**
 * The variants of {@linkcode SetupEnd}.
 *
 * @template C The type of the resource's cause
 */
type Variants<C> = Split<{
	/** The resource's lifetime ended normally, with this cause. */
	Ended: [cause: C];
	/** `init` panicked before the resource existed; this is the panic. */
	InitPanicked: [panic: Panic<unknown>];
}>;

export type { Variants as SetupEndVariants };

/**
 * Why a resource's setup was torn down: the cause of the `setup` lifetime
 * its `init` receives. `Ended(cause)` when the resource's lifetime ended
 * normally (after `deinit`), or `InitPanicked(panic)` when `init` panicked
 * and setup was torn down at once, so nothing it acquired leaks. Read it
 * with its predicates, unwraps or `match`.
 *
 * @template C The type of the resource's cause
 *
 * @example
 * ```ts
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Panic } from "@sekhmet/panic/mini";
 * import {
 * 	Ended,
 * 	InitPanicked,
 * 	type SetupEnd,
 * } from "@sekhmet/lifetime/setup-end/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const show = (end: SetupEnd<string>): string => {
 * 	return match(end)({
 * 		Ended: (cause) => `ended: ${cause}`,
 * 		InitPanicked: (panic) => `init panicked: ${panic.message}`,
 * 	});
 * };
 * const failure = new Panic({ message: "handshake failed", cause: null });
 *
 * assertEquals(show(Ended("done")), "ended: done");
 * assertEquals(show(InitPanicked(failure)), "init panicked: handshake failed");
 * ```
 */
export class SetupEnd<out C> extends Enum<Variants<C>> {}

/**
 * A setup torn down because the resource's lifetime ended normally, with
 * `cause`.
 *
 * @template C The type of the resource's cause
 * @param cause The cause the resource's lifetime ended with
 * @returns The `Ended` setup end
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ended, isEnded } from "@sekhmet/lifetime/setup-end/mini";
 *
 * assertEquals(isEnded(Ended("done")), true);
 * ```
 */
export function Ended<C>(cause: C): SetupEnd<C> {
	return new SetupEnd<C>("Ended", cause);
}

/**
 * A setup torn down at once because `init` panicked with `panic`.
 *
 * @template C The type of the resource's cause
 * @param panic `init`'s panic
 * @returns The `InitPanicked` setup end
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { InitPanicked, isInitPanicked } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const failure = new Panic({ message: "handshake failed", cause: null });
 * assertEquals(isInitPanicked(InitPanicked(failure)), true);
 * ```
 */
export function InitPanicked<C = never>(panic: Panic<unknown>): SetupEnd<C> {
	return new SetupEnd<C>("InitPanicked", panic);
}

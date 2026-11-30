/**
 * Where a lifetime stands, as mini enums: the {@linkcode Phase} class and its
 * `Alive`, `Ending` and `Ended` constructors, and the
 * {@linkcode EndFailure} its teardown can end with. Lifetime hands out the
 * main `Phase`, generated from this one.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import type { Panic } from "@sekhmet/panic/mini";

/**
 * Why ending wasn't clean: the cause the lifetime ended with, and the panic
 * of every cleanup that threw or rejected, in the order they ran.
 *
 * @template C The type of the cause
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { type EndFailure, Lifetime } from "@sekhmet/lifetime";
 * import { assert, assertEquals } from "@std/assert";
 *
 * const panics = definePanicRuntime();
 * panics.setHook(() => {}); // keep the example quiet
 * const lifetime = new Lifetime<undefined, string>({ value: undefined, panics });
 * lifetime.defer(() => {
 * 	throw new Error("socket already closed");
 * });
 *
 * const report = await lifetime.end("done").wait();
 * assert(report.isErr());
 * const failure: EndFailure<string> = report.unwrapErr();
 * assertEquals(failure.cause, "done");
 * assertEquals(failure.panics.length, 1);
 * ```
 */
export interface EndFailure<C> {
	/** The cause the lifetime ended with */
	readonly cause: C;
	/** Every cleanup's panic, in the order the cleanups ran */
	readonly panics: readonly Panic<unknown>[];
}

/**
 * The variants of {@linkcode Phase}. `Ended`'s report is spelled out as a
 * `Result`, not through `EndReport`, so gen-main converts it to main.
 *
 * @template T The type of the value the lifetime holds
 * @template C The type of the cause
 */
type Variants<T, C> = Split<{
	/** It holds its value. */
	Alive: [value: T];
	/** It has started ending, with this cause: its teardown is running. */
	Ending: [cause: C];
	/** Its teardown has finished, with this report. */
	Ended: [report: Result<C, EndFailure<C>>];
}>;

export type { Variants as PhaseVariants };

/**
 * A lifetime's phase, `Alive(value) → Ending(cause) → Ended(report)`. It is
 * read from the lifetime's `ending` and `ended` signals, never kept by hand.
 * Read it with `match`.
 *
 * @template T The type of the value the lifetime holds
 * @template C The type of the cause
 *
 * @example
 * ```ts
 * import { match } from "@sekhmet/enum/core/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Lifetime } from "@sekhmet/lifetime";
 * import { assertEquals } from "@std/assert";
 *
 * const lifetime = new Lifetime<number, string>({
 * 	value: 5432,
 * 	panics: definePanicRuntime(),
 * });
 * const describe = (): string => {
 * 	return match(lifetime.phase())({
 * 		Alive: (port) => `serving on ${port}`,
 * 		Ending: (cause) => `stopping: ${cause}`,
 * 		Ended: (report) => `stopped: ${report.unwrap()}`,
 * 	});
 * };
 *
 * assertEquals(describe(), "serving on 5432");
 * lifetime.end("done");
 * assertEquals(describe(), "stopped: done");
 * ```
 */
export class Phase<out T, out C> extends Enum<Variants<T, C>> {}

/**
 * A live lifetime's phase: it holds `value`.
 *
 * @template T The type of the value the lifetime holds
 * @template C The type of the cause
 * @param value The value the lifetime holds
 * @returns The `Alive` phase
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Alive, isAlive } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(isAlive(Alive(5432)), true);
 * ```
 */
export function Alive<T, C = never>(value: T): Phase<T, C> {
	return new Phase<T, C>("Alive", value);
}

/**
 * An ending lifetime's phase: its teardown is running, with `cause`.
 *
 * @template T The type of the value the lifetime holds
 * @template C The type of the cause
 * @param cause The cause the lifetime is ending with
 * @returns The `Ending` phase
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ending, isEnding } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(isEnding(Ending("shutdown")), true);
 * ```
 */
export function Ending<T = never, C = unknown>(cause: C): Phase<T, C> {
	return new Phase<T, C>("Ending", cause);
}

/**
 * An ended lifetime's phase: its teardown has finished, with `report`.
 *
 * @template T The type of the value the lifetime holds
 * @template C The type of the cause
 * @param report How the teardown went: `Ok(cause)`, or `Err` of an
 *   {@linkcode EndFailure}
 * @returns The `Ended` phase
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ended, isEnded } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(isEnded(Ended(Ok("done"))), true);
 * ```
 */
export function Ended<T = never, C = unknown>(
	report: Result<C, EndFailure<C>>,
): Phase<T, C> {
	return new Phase<T, C>("Ended", report);
}

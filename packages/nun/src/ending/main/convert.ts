/**
 * A stream's end with nun's own values as main: {@linkcode MainEnd} spells
 * it, and {@linkcode toMainEnd} and {@linkcode toMainOutcome} convert one.
 * The kernel builds mini ends, so the main API hands them out through
 * these: a main subscriber reads an `Ending`, or the `Result` `failFast`
 * ends with, with its methods.
 *
 * Hand-written: an end's type `R` is a type parameter, which a generated
 * main can't convert.
 *
 * @module
 */

import { Result } from "@sekhmet/enum/result";
import {
	Result as MiniResult,
	map as mapResult,
} from "@sekhmet/enum/result/mini";
import { Outcome } from "@sekhmet/panic/outcome";
import {
	type Outcome as MiniOutcome,
	map as mapOutcome,
} from "@sekhmet/panic/outcome/mini";
import { Ending as MiniEnding } from "@/src/ending/mini/core.ts";
import { Ending } from "./mod.ts";

/**
 * An end `R` with nun's own values spelled as main: an `Ending` is the main
 * `Ending`, and a `Result` (`failFast`'s end) the main `Result`, with its
 * `Ok` converted in turn. Any other end is unchanged.
 *
 * @template R The type of the end
 *
 * @example
 * ```ts
 * import { assertType, type IsExact } from "@std/testing/types";
 * import type { Result as MiniResult } from "@sekhmet/enum/result/mini";
 * import type { Result } from "@sekhmet/enum/result";
 * import type { Ending as MiniEnding } from "@sekhmet/nun/ending/mini";
 * import type { Ending } from "@sekhmet/nun/ending";
 * import type { MainEnd } from "@sekhmet/nun/ending/convert";
 *
 * assertType<IsExact<MainEnd<MiniEnding>, Ending>>(true);
 * assertType<IsExact<MainEnd<MiniResult<MiniEnding, "offline">>, Result<Ending, "offline">>>(true);
 * assertType<IsExact<MainEnd<number>, number>>(true);
 * ```
 */
export type MainEnd<R> = R extends MiniEnding
	? Ending
	: R extends MiniResult<infer A, infer E>
		? Result<MainEnd<A>, E>
		: R;

/**
 * Converts an end: a mini `Ending` becomes the main one, and a `Result` a
 * main one whose `Ok` is converted in turn. Any other value is returned as
 * it is.
 *
 * @template R The type of the end
 * @param end The end to convert
 * @returns The end, with nun's own values as main
 *
 * @example
 * ```ts
 * import { assertInstanceOf } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { Ending } from "@sekhmet/nun/ending";
 * import { toMainEnd } from "@sekhmet/nun/ending/convert";
 *
 * assertInstanceOf(toMainEnd(Done()), Ending, "the ending should be the main class");
 * ```
 */
export function toMainEnd<R>(end: R): MainEnd<R>;
export function toMainEnd(end: unknown): unknown {
	if (end instanceof MiniEnding) {
		return Ending.fromMini(end);
	}
	if (end instanceof MiniResult) {
		return Result.fromMini(mapResult(end, (ok: unknown) => toMainEnd(ok)));
	}
	return end;
}

/**
 * Converts an end's outcome: the main `Outcome`, holding the end converted
 * by {@linkcode toMainEnd}. A `Panicked` keeps its payload.
 *
 * @template R The type of the end
 * @param outcome The outcome to convert
 * @returns The main outcome
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { toMainOutcome } from "@sekhmet/nun/ending/convert";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(toMainOutcome(Ok(Done())).unwrap().isDone(), true);
 * ```
 */
export function toMainOutcome<R>(outcome: MiniOutcome<R>): Outcome<MainEnd<R>> {
	return Outcome.fromMini(mapOutcome(outcome, (end) => toMainEnd(end)));
}

/**
 * Converting between a failure mode and an `Either`: `toEither` and
 * `fromEither`, with `FailedOpen` on the left.
 *
 * @module
 */

import { match } from "@/src/core/mini/exit.ts";
import { type Either, Left, Right } from "@/src/either/mini/core.ts";
import { FailedClosed, FailedOpen, type FailureMode } from "./core.ts";

/**
 * The failure mode as an `Either`: `FailedOpen(o)` becomes `Left(o)` and
 * `FailedClosed(c)` becomes `Right(c)`, so anything written for `Either`
 * applies.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode
 * @returns The same details, on the matching side
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { leftOr } from "@sekhmet/enum/either/mini";
 * import { FailedOpen, toEither } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertEquals(leftOr(toEither(FailedOpen("cache")), "none"), "cache");
 * ```
 */
export function toEither<O, C>(self: FailureMode<O, C>): Either<O, C> {
	return match(self)<Either<O, C>>({ FailedOpen: Left, FailedClosed: Right });
}

/**
 * An `Either` as a failure mode: `Left(o)` becomes `FailedOpen(o)` and
 * `Right(c)` becomes `FailedClosed(c)`.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param either The either
 * @returns The same details, as a failure mode
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Right } from "@sekhmet/enum/either/mini";
 * import { FailedClosed, fromEither } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertEquals(fromEither(Right(503)), FailedClosed(503));
 * ```
 */
export function fromEither<O, C>(either: Either<O, C>): FailureMode<O, C> {
	return match(either)<FailureMode<O, C>>({
		Left: FailedOpen,
		Right: FailedClosed,
	});
}

/**
 * Reading an attempt as another enum: `alreadyHandled`, `handled`, `failed`
 * and `panicked` (each named after its variant) and `residue` (either
 * handled variant's) as an `Option`, `toResult` as a `Result` (resuming a
 * panic), and `toOutcome` as an `Outcome`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import {
	type Outcome,
	Err as OutcomeErr,
	Ok as OutcomeOk,
	Panicked as OutcomePanicked,
} from "@sekhmet/panic/outcome/mini";
import type { Attempt } from "./core.ts";

/**
 * The residue, if the issue ended up handled (by this attempt or before it).
 *
 * @template R The residue handling yields
 * @template E The error a failed recovery returned
 * @param self The attempt to read
 * @returns `Some(residue)` for `Handled` or `AlreadyHandled`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap as unwrapOption } from "@sekhmet/enum/option/mini";
 * import { AlreadyHandled, Failed, residue } from "@sekhmet/issue/attempt/mini";
 *
 * assertEquals(unwrapOption(residue(AlreadyHandled(8080))), 8080);
 * assertEquals(isNone(residue(Failed("offline"))), true);
 * ```
 */
export function residue<R, E>(self: Attempt<R, E>): Option<R> {
	return match(self)({
		AlreadyHandled: (value) => Some(value),
		Handled: (value) => Some(value),
		Failed: () => None<R>(),
		Panicked: () => None<R>(),
	});
}

/**
 * The residue, if the issue was handled before this attempt (or by another
 * attempt that finished first).
 *
 * @template R The residue handling yields
 * @template E The error a failed recovery returned
 * @param self The attempt to read
 * @returns `Some(residue)` for `AlreadyHandled`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap as unwrapOption } from "@sekhmet/enum/option/mini";
 * import { AlreadyHandled, alreadyHandled, Handled } from "@sekhmet/issue/attempt/mini";
 *
 * assertEquals(unwrapOption(alreadyHandled(AlreadyHandled(8080))), 8080);
 * assertEquals(isNone(alreadyHandled(Handled(8080))), true);
 * ```
 */
export function alreadyHandled<R, E>(self: Attempt<R, E>): Option<R> {
	return match(self)({
		AlreadyHandled: (value) => Some(value),
		Handled: () => None<R>(),
		Failed: () => None<R>(),
		Panicked: () => None<R>(),
	});
}

/**
 * The residue, if this attempt handled the issue.
 *
 * @template R The residue handling yields
 * @template E The error a failed recovery returned
 * @param self The attempt to read
 * @returns `Some(residue)` for `Handled`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap as unwrapOption } from "@sekhmet/enum/option/mini";
 * import { AlreadyHandled, Handled, handled } from "@sekhmet/issue/attempt/mini";
 *
 * assertEquals(unwrapOption(handled(Handled(8080))), 8080);
 * assertEquals(isNone(handled(AlreadyHandled(8080))), true);
 * ```
 */
export function handled<R, E>(self: Attempt<R, E>): Option<R> {
	return match(self)({
		AlreadyHandled: () => None<R>(),
		Handled: (value) => Some(value),
		Failed: () => None<R>(),
		Panicked: () => None<R>(),
	});
}

/**
 * The recovery's error, if the attempt failed.
 *
 * @template R The residue handling yields
 * @template E The error a failed recovery returned
 * @param self The attempt to read
 * @returns `Some(error)` for `Failed`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap as unwrapOption } from "@sekhmet/enum/option/mini";
 * import { Failed, failed, Handled } from "@sekhmet/issue/attempt/mini";
 *
 * assertEquals(unwrapOption(failed(Failed("offline"))), "offline");
 * assertEquals(isNone(failed(Handled(8080))), true);
 * ```
 */
export function failed<R, E>(self: Attempt<R, E>): Option<E> {
	return match(self)({
		AlreadyHandled: () => None<E>(),
		Handled: () => None<E>(),
		Failed: (value) => Some(value),
		Panicked: () => None<E>(),
	});
}

/**
 * The panic payload, if the recovery panicked. It is `unknown`, as a thrown
 * value is.
 *
 * @template R The residue handling yields
 * @template E The error a failed recovery returned
 * @param self The attempt to read
 * @returns `Some(payload)` for `Panicked`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap as unwrapOption } from "@sekhmet/enum/option/mini";
 * import { Failed, Panicked, panicked } from "@sekhmet/issue/attempt/mini";
 *
 * assertEquals(unwrapOption(panicked(Panicked("bad cache"))), "bad cache");
 * assertEquals(isNone(panicked(Failed("offline"))), true);
 * ```
 */
export function panicked<R, E>(self: Attempt<R, E>): Option<unknown> {
	return match(self)({
		AlreadyHandled: () => None<unknown>(),
		Handled: () => None<unknown>(),
		Failed: () => None<unknown>(),
		Panicked: (payload) => Some(payload),
	});
}

/**
 * The attempt as a `Result`: `Ok(residue)` when the issue ended up handled
 * (by this attempt or before it), `Err(error)` when the recovery failed.
 * Which of the two handled variants it was is dropped. A `Result` has no
 * room for a panic, so a `Panicked` attempt is resumed: its payload is
 * thrown again, as `Outcome`'s `resume` does. Use {@linkcode toOutcome} to
 * keep it.
 *
 * @template R The residue handling yields
 * @template E The error a failed recovery returned
 * @param self The attempt to convert
 * @returns The residue as `Ok`, or the error as `Err`
 * @throws The panic payload, if the attempt is `Panicked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap as unwrapResult, unwrapErr } from "@sekhmet/enum/result/mini";
 * import { AlreadyHandled, Failed, toResult } from "@sekhmet/issue/attempt/mini";
 *
 * assertEquals(unwrapResult(toResult(AlreadyHandled(8080))), 8080);
 * assertEquals(unwrapErr(toResult(Failed("offline"))), "offline");
 * ```
 */
export function toResult<R, E>(self: Attempt<R, E>): Result<R, E> {
	return match(self)({
		AlreadyHandled: (value) => Ok<R, E>(value),
		Handled: (value) => Ok<R, E>(value),
		Failed: (value) => Err<R, E>(value),
		Panicked: (payload): never => {
			throw payload;
		},
	});
}

/**
 * The attempt as an `Outcome`: `Ok(residue)` when the issue ended up handled
 * (by this attempt or before it), `Err(error)` when the recovery failed, and
 * `Panicked(payload)` when it panicked. Which of the two handled variants it
 * was is dropped.
 *
 * @template R The residue handling yields
 * @template E The error a failed recovery returned
 * @param self The attempt to convert
 * @returns The residue as `Ok`, the error as `Err`, or the payload as `Panicked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isPanicked, unwrapErr } from "@sekhmet/panic/outcome/mini";
 * import { Failed, Panicked, toOutcome } from "@sekhmet/issue/attempt/mini";
 *
 * assertEquals(unwrapErr(toOutcome(Failed("offline"))), "offline");
 * assertEquals(isPanicked(toOutcome(Panicked("bad cache"))), true);
 * ```
 */
export function toOutcome<R, E>(self: Attempt<R, E>): Outcome<R, E, unknown> {
	return match(self)({
		AlreadyHandled: (value) => OutcomeOk<R, E, unknown>(value),
		Handled: (value) => OutcomeOk<R, E, unknown>(value),
		Failed: (value) => OutcomeErr<R, E, unknown>(value),
		Panicked: (payload) => OutcomePanicked<R, E, unknown>(payload),
	});
}

/**
 * Reading what a rollback reason holds: `aborted` and `panicked`, as
 * `Option`s.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { RollbackReason } from "./core.ts";

/**
 * Reads the error of a body that returned `Err`.
 *
 * @param self The reason to read
 * @returns `Some(err)` for `Aborted`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Aborted, aborted, Panicked } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * assertEquals(unwrap(aborted(Aborted("overdrawn"))), "overdrawn");
 * assertEquals(isNone(aborted(Panicked("boom"))), true);
 * ```
 */
export function aborted(self: RollbackReason): Option<unknown> {
	return match(self)({
		Aborted: (err) => Some(err),
		Panicked: () => None<unknown>(),
	});
}

/**
 * Reads the payload of a body that panicked.
 *
 * @param self The reason to read
 * @returns `Some(payload)` for `Panicked`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Aborted, Panicked, panicked } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * assertEquals(unwrap(panicked(Panicked("boom"))), "boom");
 * assertEquals(isNone(panicked(Aborted("overdrawn"))), true);
 * ```
 */
export function panicked(self: RollbackReason): Option<unknown> {
	return match(self)({
		Aborted: () => None<unknown>(),
		Panicked: (payload) => Some(payload),
	});
}

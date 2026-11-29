/**
 * Reading an issue state: the `value` an `Unhandled` state holds, or the
 * `residue` a `Handled` one holds, as an `Option`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { IssueState } from "./core.ts";

/**
 * The value an `Unhandled` state holds.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to read
 * @returns `Some(value)` when `Unhandled`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Handled, type IssueState, Unhandled, value } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(unwrap(value(pending)), "app.json");
 * assertEquals(isNone(value(done)), true);
 * ```
 */
export function value<T, R>(self: IssueState<T, R>): Option<T> {
	return match(self)({
		Unhandled: (held) => Some(held),
		Handled: () => None<T>(),
	});
}

/**
 * The residue a `Handled` state holds.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to read
 * @returns `Some(residue)` when `Handled`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Handled, type IssueState, residue, Unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(unwrap(residue(done)), 8080);
 * assertEquals(isNone(residue(pending)), true);
 * ```
 */
export function residue<T, R>(self: IssueState<T, R>): Option<R> {
	return match(self)({
		Unhandled: () => None<R>(),
		Handled: (held) => Some(held),
	});
}

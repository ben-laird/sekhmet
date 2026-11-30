/**
 * Reading an issue state as an `Option`: `unhandled` for the value an
 * `Unhandled` state holds, `handled` for the residue a `Handled` one holds.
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
 * import { Handled, type IssueState, Unhandled, unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(unwrap(unhandled(pending)), "app.json");
 * assertEquals(isNone(unhandled(done)), true);
 * ```
 */
export function unhandled<T, R>(self: IssueState<T, R>): Option<T> {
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
 * import { Handled, handled, type IssueState, Unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(unwrap(handled(done)), 8080);
 * assertEquals(isNone(handled(pending)), true);
 * ```
 */
export function handled<T, R>(self: IssueState<T, R>): Option<R> {
	return match(self)({
		Unhandled: () => None<R>(),
		Handled: (held) => Some(held),
	});
}

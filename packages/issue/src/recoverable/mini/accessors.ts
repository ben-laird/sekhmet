/**
 * Reading a recoverable state as an `Option`: `unhandled` for the value an
 * `Unhandled` state holds, `handled` for the residue a `Handled` one holds.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Recoverable } from "./core.ts";

/**
 * The value an `Unhandled` state holds.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to read
 * @returns `Some(value)` when `Unhandled`, else `None`
 */
export function unhandled<T, R>(self: Recoverable<T, R>): Option<T> {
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
 */
export function handled<T, R>(self: Recoverable<T, R>): Option<R> {
	return match(self)({
		Unhandled: () => None<R>(),
		Handled: (held) => Some(held),
	});
}

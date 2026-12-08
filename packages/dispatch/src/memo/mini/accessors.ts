/**
 * Reading a memo as an `Option`: `value` and `poisoned`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Memo } from "./core.ts";

/**
 * The computation's value: `Some` of it for `Value`, else `None`.
 *
 * @param self The memo to read
 * @returns `Some(value)` for `Value`, else `None`
 */
export function value<T>(self: Memo<T>): Option<T> {
	return match(self)({
		Unset: () => None<T>(),
		Value: (value) => Some(value),
		Poisoned: () => None<T>(),
	});
}

/**
 * What the computation threw: `Some` of it for `Poisoned`, else `None`.
 *
 * @param self The memo to read
 * @returns `Some(payload)` for `Poisoned`, else `None`
 */
export function poisoned<T>(self: Memo<T>): Option<unknown> {
	return match(self)({
		Unset: () => None<unknown>(),
		Value: () => None<unknown>(),
		Poisoned: (payload) => Some(payload),
	});
}

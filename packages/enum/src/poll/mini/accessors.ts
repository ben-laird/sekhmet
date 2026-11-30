/**
 * Reading a poll as an `Option`: `ready`.
 *
 * @module
 */

import { match } from "@/src/core/mini/exit.ts";
import { None, type Option, Some } from "@/src/option/mini/core.ts";
import type { Poll } from "./core.ts";

/**
 * The value, if the poll is ready.
 *
 * @template T The type of the value
 * @param self The poll to read
 * @returns `Some(value)` if `Ready`, `None` if `Pending`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Pending, Ready, ready } from "@sekhmet/enum/poll/mini";
 *
 * assertEquals(unwrap(ready(Ready(42))), 42);
 * assertEquals(isNone(ready(Pending<number>())), true);
 * ```
 */
export function ready<T>(self: Poll<T>): Option<T> {
	return match(self)({
		Ready: (value) => Some(value),
		Pending: () => None<T>(),
	});
}

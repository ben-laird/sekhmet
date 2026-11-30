/**
 * Reading a Registration as an `Option`: `registered`, `afterEnd`.
 *
 * @module
 */

import type { Unsubscribe } from "@sekhmet/dispatch";
import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import type { Panic } from "@sekhmet/panic/mini";
import type { Vow } from "@sekhmet/vow/mini";
import type { Registration } from "./core.ts";

/**
 * The function that removes a registered cleanup: `Some` of it for `Registered`, else `None`.
 *
 * @param self The registration to read
 * @returns `Some(unregister)` for `Registered`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { DuringEnd, registered, Registered } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * assertEquals(unwrap(registered(Registered(UNREGISTER)))(), true);
 * assertEquals(isNone(registered(DuringEnd())), true);
 * ```
 */
export function registered(self: Registration): Option<Unsubscribe> {
	return match(self)({
		Registered: (value) => Some(value),
		DuringEnd: () => None<Unsubscribe>(),
		AfterEnd: () => None<Unsubscribe>(),
	});
}

/**
 * How a cleanup run at once went: `Some` of its vow for `AfterEnd`, else `None`.
 *
 * @param self The registration to read
 * @returns `Some(ran)` for `AfterEnd`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { isOk, Ok } from "@sekhmet/enum/result/mini";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { isResolvedAnd, resolved } from "@sekhmet/vow/mini";
 * import { afterEnd, AfterEnd, Registered } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * const RAN = resolved(Ok<void, Panic<unknown>>(undefined));
 * assertEquals(isResolvedAnd(unwrap(afterEnd(AfterEnd(RAN))), isOk), true);
 * assertEquals(isNone(afterEnd(Registered(UNREGISTER))), true);
 * ```
 */
export function afterEnd(
	self: Registration,
): Option<Vow<Result<void, Panic<unknown>>>> {
	return match(self)({
		Registered: () => None<Vow<Result<void, Panic<unknown>>>>(),
		DuringEnd: () => None<Vow<Result<void, Panic<unknown>>>>(),
		AfterEnd: (value) => Some(value),
	});
}

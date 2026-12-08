/**
 * Reading a Phase as an `Option`: `alive`, `ending`, `ended`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import type { EndFailure, Phase } from "./core.ts";

/**
 * The value a live lifetime holds: `Some` of it for `Alive`, else `None`.
 *
 * @param self The phase to read
 * @returns `Some(value)` for `Alive`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { alive, Alive, Ending } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(unwrap(alive(Alive(5432))), 5432);
 * assertEquals(isNone(alive(Ending("shutdown"))), true);
 * ```
 */
export function alive<T, C>(self: Phase<T, C>): Option<T> {
	return match(self)({
		Alive: (value) => Some(value),
		Ending: () => None<T>(),
		Ended: () => None<T>(),
	});
}

/**
 * The cause an ending lifetime ends with: `Some` of it for `Ending`, else `None`.
 *
 * @param self The phase to read
 * @returns `Some(cause)` for `Ending`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ended, ending, Ending } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(unwrap(ending(Ending("shutdown"))), "shutdown");
 * assertEquals(isNone(ending(Ended(Ok("done")))), true);
 * ```
 */
export function ending<T, C>(self: Phase<T, C>): Option<C> {
	return match(self)({
		Alive: () => None<C>(),
		Ending: (value) => Some(value),
		Ended: () => None<C>(),
	});
}

/**
 * The report an ended lifetime's teardown gave: `Some` of it for `Ended`, else `None`.
 *
 * @param self The phase to read
 * @returns `Some(report)` for `Ended`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Alive, ended, Ended } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(union(unwrap(ended(Ended(Ok("done"))))), "done");
 * assertEquals(isNone(ended(Alive(5432))), true);
 * ```
 */
export function ended<T, C>(
	self: Phase<T, C>,
): Option<Result<C, EndFailure<C>>> {
	return match(self)({
		Alive: () => None<Result<C, EndFailure<C>>>(),
		Ending: () => None<Result<C, EndFailure<C>>>(),
		Ended: (value) => Some(value),
	});
}

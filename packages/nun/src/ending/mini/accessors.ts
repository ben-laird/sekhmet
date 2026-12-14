/**
 * Reading what an ending holds as an `Option`: `closed`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Closing, Ending } from "./core.ts";

/**
 * Reads who severed the connection.
 *
 * @param self The ending to read
 * @returns `Some(closing)` for `Closed`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Closed, closed, Done } from "@sekhmet/nun/ending/mini";
 *
 * assertEquals(unwrap(closed(Closed({ by: "sender" }))), { by: "sender" });
 * assertEquals(isNone(closed(Done())), true);
 * ```
 */
export function closed(self: Ending): Option<Closing> {
	return match(self)({
		Done: () => None<Closing>(),
		Closed: (closing) => Some(closing),
	});
}

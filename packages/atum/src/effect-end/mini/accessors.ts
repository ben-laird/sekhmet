/**
 * Reading what an effect's end holds: `panicked`, as an `Option`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { EffectEnd } from "./core.ts";

/**
 * Reads the payload of an effect whose body panicked.
 *
 * @param self The end to read
 * @returns `Some(payload)` for `Panicked`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Disposed, Panicked, panicked } from "@sekhmet/atum/effect-end/mini";
 *
 * assertEquals(unwrap(panicked(Panicked("boom"))), "boom");
 * assertEquals(isNone(panicked(Disposed())), true);
 * ```
 */
export function panicked(self: EffectEnd): Option<unknown> {
	return match(self)({
		Disposed: () => None<unknown>(),
		Panicked: (payload) => Some(payload),
	});
}

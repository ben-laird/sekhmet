/**
 * Reading a BreakerEvent as an `Option`: `admission`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Admission, BreakerEvent } from "./core.ts";

/**
 * How the call this event is about got through: `Some` of its admission for `success`, `failure` or `release`, else `None`.
 *
 * @param self The value to read
 * @returns `Some(admission)` for `success`, `failure` or `release`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { admission, probe, success } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrap(admission(success({ through: "trial", generation: 5 }))), { through: "trial", generation: 5 });
 * assertEquals(isNone(admission(probe())), true);
 * ```
 */
export function admission(self: BreakerEvent): Option<Admission> {
	return match(self)({
		success: (value) => Some(value),
		failure: (value) => Some(value),
		probe: () => None<Admission>(),
		trial: () => None<Admission>(),
		release: (value) => Some(value),
	});
}

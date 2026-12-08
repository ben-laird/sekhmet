/**
 * Reading a BreakerEvent as an `Option`: `success`, `failure` and
 * `release`, each the admission its own variant holds.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Admission, BreakerEvent } from "./core.ts";

/**
 * The admission, if the event is `Success`: a call let through as `admitted` succeeded.
 *
 * @param self The event to read
 * @returns `Some(admitted)` for `Success`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Success, Probe, success } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrap(success(Success({ through: "closed", generation: 0 }))), { through: "closed", generation: 0 });
 * assertEquals(isNone(success(Probe())), true);
 * ```
 */
export function success(self: BreakerEvent): Option<Admission> {
	return match(self)({
		Success: (admitted) => Some(admitted),
		Failure: () => None<Admission>(),
		Probe: () => None<Admission>(),
		Trial: () => None<Admission>(),
		Release: () => None<Admission>(),
	});
}

/**
 * The admission, if the event is `Failure`: a call let through as `admitted` failed.
 *
 * @param self The event to read
 * @returns `Some(admitted)` for `Failure`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Failure, Probe, failure } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrap(failure(Failure({ through: "trial", generation: 3 }))), { through: "trial", generation: 3 });
 * assertEquals(isNone(failure(Probe())), true);
 * ```
 */
export function failure(self: BreakerEvent): Option<Admission> {
	return match(self)({
		Success: () => None<Admission>(),
		Failure: (admitted) => Some(admitted),
		Probe: () => None<Admission>(),
		Trial: () => None<Admission>(),
		Release: () => None<Admission>(),
	});
}

/**
 * The admission, if the event is `Release`: a trial's report panicked and its slot is freed.
 *
 * @param self The event to read
 * @returns `Some(admitted)` for `Release`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Release, Probe, release } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrap(release(Release({ through: "trial", generation: 5 }))), { through: "trial", generation: 5 });
 * assertEquals(isNone(release(Probe())), true);
 * ```
 */
export function release(self: BreakerEvent): Option<Admission> {
	return match(self)({
		Success: () => None<Admission>(),
		Failure: () => None<Admission>(),
		Probe: () => None<Admission>(),
		Trial: () => None<Admission>(),
		Release: (admitted) => Some(admitted),
	});
}

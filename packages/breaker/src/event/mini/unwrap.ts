/**
 * Getting a value out of a BreakerEvent: for `success`, `failure` or `release`, `expect…` and
 * `unwrap…` return what it holds and panic otherwise, and `unwrap…Or` and
 * `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { panic } from "@sekhmet/panic/mini/core";
import type { Admission, BreakerEvent } from "./core.ts";

/**
 * Returns the admission of `success`, `failure` or `release`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `success`, `failure` or `release`
 * @returns The admission
 * @throws {Panic} With `message`, and the value as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectAdmission, probe, success } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(expectAdmission(success({ through: "trial", generation: 5 }), "must be Admission"), { through: "trial", generation: 5 });
 * assertThrows(() => expectAdmission(probe(), "must be Admission"), Error, "must be Admission");
 * ```
 */
export function expectAdmission(
	self: BreakerEvent,
	message: string,
): Admission {
	return match(self)({
		success: (value) => value,
		failure: (value) => value,
		probe: () => panic({ message, cause: self }),
		trial: () => panic({ message, cause: self }),
		release: (value) => value,
	});
}

/**
 * Returns the admission of `success`, `failure` or `release`, or panics otherwise. Prefer
 * {@linkcode expectAdmission}, whose message says why it should be `success`, `failure` or `release`.
 *
 * @param self The value to unwrap
 * @returns The admission
 * @throws {Panic} BreakerEvent unwrapAdmission failed!, with the value as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { probe, success, unwrapAdmission } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapAdmission(success({ through: "trial", generation: 5 })), { through: "trial", generation: 5 });
 * assertThrows(() => unwrapAdmission(probe()), Error, "BreakerEvent unwrapAdmission failed!");
 * ```
 */
export function unwrapAdmission(self: BreakerEvent): Admission {
	return expectAdmission(self, "BreakerEvent unwrapAdmission failed!");
}

/**
 * Returns the admission of `success`, `failure` or `release`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The admission to return if it is not `success`, `failure` or `release`
 * @returns The admission, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { probe, success, unwrapAdmissionOr } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapAdmissionOr(success({ through: "trial", generation: 5 }), { through: "closed", generation: 0 }), { through: "trial", generation: 5 });
 * assertEquals(unwrapAdmissionOr(probe(), { through: "closed", generation: 0 }), { through: "closed", generation: 0 });
 * ```
 */
export function unwrapAdmissionOr(
	self: BreakerEvent,
	fallback: Admission,
): Admission {
	return match(self)({
		success: (value) => value,
		failure: (value) => value,
		probe: () => fallback,
		trial: () => fallback,
		release: (value) => value,
	});
}

/**
 * Returns the admission of `success`, `failure` or `release`, or computes one from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the admission from the value, if it is not `success`, `failure` or `release`
 * @returns The admission, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { probe, success, unwrapAdmissionOrElse } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapAdmissionOrElse(probe(), () => ({ through: "closed", generation: 0 })), { through: "closed", generation: 0 });
 * ```
 */
export function unwrapAdmissionOrElse(
	self: BreakerEvent,
	fallback: (other: BreakerEvent) => Admission,
): Admission {
	return match(self)({
		success: (value) => value,
		failure: (value) => value,
		probe: () => fallback(self),
		trial: () => fallback(self),
		release: (value) => value,
	});
}

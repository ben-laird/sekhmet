/**
 * Getting the admission out of a BreakerEvent: for `Success`, `Failure`
 * or `Release`, `expect…` and `unwrap…` return what that variant holds and
 * panic otherwise, and `unwrap…Or` and `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { panic } from "@sekhmet/panic/mini/core";
import type { Admission, BreakerEvent } from "./core.ts";

/**
 * Returns the admission of a `Success` event, or panics with `message`
 * otherwise.
 *
 * @param self The event to unwrap
 * @param message The panic's message if it is not `Success`
 * @returns The admission
 * @throws {Panic} With `message`, and the event as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectSuccess, Success, Probe } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(expectSuccess(Success({ through: "closed", generation: 0 }), "must be Success"), { through: "closed", generation: 0 });
 * assertThrows(() => expectSuccess(Probe(), "must be Success"), Error, "must be Success");
 * ```
 */
export function expectSuccess(self: BreakerEvent, message: string): Admission {
	return match(self)({
		Success: (admitted) => admitted,
		Failure: () => panic({ message, cause: self }),
		Probe: () => panic({ message, cause: self }),
		Trial: () => panic({ message, cause: self }),
		Release: () => panic({ message, cause: self }),
	});
}

/**
 * Returns the admission of a `Success` event, or panics otherwise. Prefer
 * {@linkcode expectSuccess}, whose message says why it should be `Success`.
 *
 * @param self The event to unwrap
 * @returns The admission
 * @throws {Panic} BreakerEvent unwrapSuccess failed!, with the event as its
 * cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Success, Probe, unwrapSuccess } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapSuccess(Success({ through: "closed", generation: 0 })), { through: "closed", generation: 0 });
 * assertThrows(() => unwrapSuccess(Probe()), Error, "BreakerEvent unwrapSuccess failed!");
 * ```
 */
export function unwrapSuccess(self: BreakerEvent): Admission {
	return expectSuccess(self, "BreakerEvent unwrapSuccess failed!");
}

/**
 * Returns the admission of a `Success` event, or `fallback` otherwise.
 *
 * @param self The event to unwrap
 * @param fallback The admission to return if it is not `Success`
 * @returns The admission, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success, Probe, unwrapSuccessOr } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapSuccessOr(Probe(), { through: "closed", generation: 0 }), { through: "closed", generation: 0 });
 * assertEquals(unwrapSuccessOr(Success({ through: "closed", generation: 0 }), { through: "closed", generation: 9 }), { through: "closed", generation: 0 });
 * ```
 */
export function unwrapSuccessOr(
	self: BreakerEvent,
	fallback: Admission,
): Admission {
	return match(self)({
		Success: (admitted) => admitted,
		Failure: () => fallback,
		Probe: () => fallback,
		Trial: () => fallback,
		Release: () => fallback,
	});
}

/**
 * Returns the admission of a `Success` event, or computes one from the
 * event otherwise.
 *
 * @param self The event to unwrap
 * @param fallback Computes the admission from the event, if it is not `Success`
 * @returns The admission, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Probe, unwrapSuccessOrElse } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapSuccessOrElse(Probe(), () => ({ through: "closed", generation: 0 })), { through: "closed", generation: 0 });
 * ```
 */
export function unwrapSuccessOrElse(
	self: BreakerEvent,
	fallback: (other: BreakerEvent) => Admission,
): Admission {
	return match(self)({
		Success: (admitted) => admitted,
		Failure: () => fallback(self),
		Probe: () => fallback(self),
		Trial: () => fallback(self),
		Release: () => fallback(self),
	});
}

/**
 * Returns the admission of a `Failure` event, or panics with `message`
 * otherwise.
 *
 * @param self The event to unwrap
 * @param message The panic's message if it is not `Failure`
 * @returns The admission
 * @throws {Panic} With `message`, and the event as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectFailure, Failure, Probe } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(expectFailure(Failure({ through: "trial", generation: 3 }), "must be Failure"), { through: "trial", generation: 3 });
 * assertThrows(() => expectFailure(Probe(), "must be Failure"), Error, "must be Failure");
 * ```
 */
export function expectFailure(self: BreakerEvent, message: string): Admission {
	return match(self)({
		Success: () => panic({ message, cause: self }),
		Failure: (admitted) => admitted,
		Probe: () => panic({ message, cause: self }),
		Trial: () => panic({ message, cause: self }),
		Release: () => panic({ message, cause: self }),
	});
}

/**
 * Returns the admission of a `Failure` event, or panics otherwise. Prefer
 * {@linkcode expectFailure}, whose message says why it should be `Failure`.
 *
 * @param self The event to unwrap
 * @returns The admission
 * @throws {Panic} BreakerEvent unwrapFailure failed!, with the event as its
 * cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Failure, Probe, unwrapFailure } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapFailure(Failure({ through: "trial", generation: 3 })), { through: "trial", generation: 3 });
 * assertThrows(() => unwrapFailure(Probe()), Error, "BreakerEvent unwrapFailure failed!");
 * ```
 */
export function unwrapFailure(self: BreakerEvent): Admission {
	return expectFailure(self, "BreakerEvent unwrapFailure failed!");
}

/**
 * Returns the admission of a `Failure` event, or `fallback` otherwise.
 *
 * @param self The event to unwrap
 * @param fallback The admission to return if it is not `Failure`
 * @returns The admission, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failure, Probe, unwrapFailureOr } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapFailureOr(Probe(), { through: "closed", generation: 0 }), { through: "closed", generation: 0 });
 * assertEquals(unwrapFailureOr(Failure({ through: "trial", generation: 3 }), { through: "closed", generation: 9 }), { through: "trial", generation: 3 });
 * ```
 */
export function unwrapFailureOr(
	self: BreakerEvent,
	fallback: Admission,
): Admission {
	return match(self)({
		Success: () => fallback,
		Failure: (admitted) => admitted,
		Probe: () => fallback,
		Trial: () => fallback,
		Release: () => fallback,
	});
}

/**
 * Returns the admission of a `Failure` event, or computes one from the
 * event otherwise.
 *
 * @param self The event to unwrap
 * @param fallback Computes the admission from the event, if it is not `Failure`
 * @returns The admission, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Probe, unwrapFailureOrElse } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapFailureOrElse(Probe(), () => ({ through: "closed", generation: 0 })), { through: "closed", generation: 0 });
 * ```
 */
export function unwrapFailureOrElse(
	self: BreakerEvent,
	fallback: (other: BreakerEvent) => Admission,
): Admission {
	return match(self)({
		Success: () => fallback(self),
		Failure: (admitted) => admitted,
		Probe: () => fallback(self),
		Trial: () => fallback(self),
		Release: () => fallback(self),
	});
}

/**
 * Returns the admission of a `Release` event, or panics with `message`
 * otherwise.
 *
 * @param self The event to unwrap
 * @param message The panic's message if it is not `Release`
 * @returns The admission
 * @throws {Panic} With `message`, and the event as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectRelease, Release, Probe } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(expectRelease(Release({ through: "trial", generation: 5 }), "must be Release"), { through: "trial", generation: 5 });
 * assertThrows(() => expectRelease(Probe(), "must be Release"), Error, "must be Release");
 * ```
 */
export function expectRelease(self: BreakerEvent, message: string): Admission {
	return match(self)({
		Success: () => panic({ message, cause: self }),
		Failure: () => panic({ message, cause: self }),
		Probe: () => panic({ message, cause: self }),
		Trial: () => panic({ message, cause: self }),
		Release: (admitted) => admitted,
	});
}

/**
 * Returns the admission of a `Release` event, or panics otherwise. Prefer
 * {@linkcode expectRelease}, whose message says why it should be `Release`.
 *
 * @param self The event to unwrap
 * @returns The admission
 * @throws {Panic} BreakerEvent unwrapRelease failed!, with the event as its
 * cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Release, Probe, unwrapRelease } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapRelease(Release({ through: "trial", generation: 5 })), { through: "trial", generation: 5 });
 * assertThrows(() => unwrapRelease(Probe()), Error, "BreakerEvent unwrapRelease failed!");
 * ```
 */
export function unwrapRelease(self: BreakerEvent): Admission {
	return expectRelease(self, "BreakerEvent unwrapRelease failed!");
}

/**
 * Returns the admission of a `Release` event, or `fallback` otherwise.
 *
 * @param self The event to unwrap
 * @param fallback The admission to return if it is not `Release`
 * @returns The admission, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Release, Probe, unwrapReleaseOr } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapReleaseOr(Probe(), { through: "closed", generation: 0 }), { through: "closed", generation: 0 });
 * assertEquals(unwrapReleaseOr(Release({ through: "trial", generation: 5 }), { through: "closed", generation: 9 }), { through: "trial", generation: 5 });
 * ```
 */
export function unwrapReleaseOr(
	self: BreakerEvent,
	fallback: Admission,
): Admission {
	return match(self)({
		Success: () => fallback,
		Failure: () => fallback,
		Probe: () => fallback,
		Trial: () => fallback,
		Release: (admitted) => admitted,
	});
}

/**
 * Returns the admission of a `Release` event, or computes one from the
 * event otherwise.
 *
 * @param self The event to unwrap
 * @param fallback Computes the admission from the event, if it is not `Release`
 * @returns The admission, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Probe, unwrapReleaseOrElse } from "@sekhmet/breaker/event/mini";
 *
 * assertEquals(unwrapReleaseOrElse(Probe(), () => ({ through: "closed", generation: 0 })), { through: "closed", generation: 0 });
 * ```
 */
export function unwrapReleaseOrElse(
	self: BreakerEvent,
	fallback: (other: BreakerEvent) => Admission,
): Admission {
	return match(self)({
		Success: () => fallback(self),
		Failure: () => fallback(self),
		Probe: () => fallback(self),
		Trial: () => fallback(self),
		Release: (admitted) => admitted,
	});
}

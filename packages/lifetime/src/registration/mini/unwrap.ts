/**
 * Getting a value out of a Registration: for `Registered` and `AfterEnd`, `expect…` and
 * `unwrap…` return what it holds and panic otherwise, and `unwrap…Or` and
 * `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import type { Unsubscribe } from "@sekhmet/dispatch";
import { match } from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import type { Panic } from "@sekhmet/panic/mini";
import { panic } from "@sekhmet/panic/mini/core";
import type { Vow } from "@sekhmet/vow/mini";
import type { Registration } from "./core.ts";

/**
 * Returns the function that unregisters it of `Registered`, or panics with `message` otherwise.
 *
 * @param self The registration to unwrap
 * @param message The panic's message if it is not `Registered`
 * @returns The function that unregisters it
 * @throws {Panic} With `message`, and the registration as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { DuringEnd, expectRegistered, Registered } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * assertEquals(expectRegistered(Registered(UNREGISTER), "must be Registered")(), true);
 * assertThrows(() => expectRegistered(DuringEnd(), "must be Registered"), Error, "must be Registered");
 * ```
 */
export function expectRegistered(
	self: Registration,
	message: string,
): Unsubscribe {
	return match(self)({
		Registered: (value) => value,
		DuringEnd: () => panic({ message, cause: self }),
		AfterEnd: () => panic({ message, cause: self }),
	});
}

/**
 * Returns the function that unregisters it of `Registered`, or panics otherwise. Prefer
 * {@linkcode expectRegistered}, whose message says why it should be `Registered`.
 *
 * @param self The registration to unwrap
 * @returns The function that unregisters it
 * @throws {Panic} Registration unwrapRegistered failed!, with the registration as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { DuringEnd, Registered, unwrapRegistered } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * assertEquals(unwrapRegistered(Registered(UNREGISTER))(), true);
 * assertThrows(() => unwrapRegistered(DuringEnd()), Error, "Registration unwrapRegistered failed!");
 * ```
 */
export function unwrapRegistered(self: Registration): Unsubscribe {
	return expectRegistered(self, "Registration unwrapRegistered failed!");
}

/**
 * Returns the function that unregisters it of `Registered`, or `fallback` otherwise.
 *
 * @param self The registration to unwrap
 * @param fallback What to return if it is not `Registered`
 * @returns The function that unregisters it, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuringEnd, Registered, type Registration, unwrapRegisteredOr } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * const other: Registration = DuringEnd();
 * assertEquals(unwrapRegisteredOr(Registered(UNREGISTER), () => false)(), true);
 * assertEquals(unwrapRegisteredOr(other, () => false)(), false);
 * ```
 */
export function unwrapRegisteredOr(
	self: Registration,
	fallback: Unsubscribe,
): Unsubscribe {
	return match(self)({
		Registered: (value) => value,
		DuringEnd: () => fallback,
		AfterEnd: () => fallback,
	});
}

/**
 * Returns the function that unregisters it of `Registered`, or computes a stand-in from the registration
 * otherwise.
 *
 * @param self The registration to unwrap
 * @param fallback Computes the stand-in from the registration, if it is not `Registered`
 * @returns The function that unregisters it, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuringEnd, type Registration, unwrapRegisteredOrElse } from "@sekhmet/lifetime/registration/mini";
 *
 * const other: Registration = DuringEnd();
 * assertEquals(unwrapRegisteredOrElse(other, () => () => false)(), false);
 * ```
 */
export function unwrapRegisteredOrElse(
	self: Registration,
	fallback: (other: Registration) => Unsubscribe,
): Unsubscribe {
	return match(self)({
		Registered: (value) => value,
		DuringEnd: () => fallback(self),
		AfterEnd: () => fallback(self),
	});
}

/**
 * Returns how the cleanup's run went of `AfterEnd`, or panics with `message` otherwise.
 *
 * @param self The registration to unwrap
 * @param message The panic's message if it is not `AfterEnd`
 * @returns How the cleanup's run went
 * @throws {Panic} With `message`, and the registration as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { isOk, Ok } from "@sekhmet/enum/result/mini";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { isResolvedAnd, resolved } from "@sekhmet/vow/mini";
 * import { AfterEnd, expectAfterEnd, Registered } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * const RAN = resolved(Ok<void, Panic<unknown>>(undefined));
 * assertEquals(isResolvedAnd(expectAfterEnd(AfterEnd(RAN), "must be AfterEnd"), isOk), true);
 * assertThrows(() => expectAfterEnd(Registered(UNREGISTER), "must be AfterEnd"), Error, "must be AfterEnd");
 * ```
 */
export function expectAfterEnd(
	self: Registration,
	message: string,
): Vow<Result<void, Panic<unknown>>> {
	return match(self)({
		Registered: () => panic({ message, cause: self }),
		DuringEnd: () => panic({ message, cause: self }),
		AfterEnd: (value) => value,
	});
}

/**
 * Returns how the cleanup's run went of `AfterEnd`, or panics otherwise. Prefer
 * {@linkcode expectAfterEnd}, whose message says why it should be `AfterEnd`.
 *
 * @param self The registration to unwrap
 * @returns How the cleanup's run went
 * @throws {Panic} Registration unwrapAfterEnd failed!, with the registration as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { isOk, Ok } from "@sekhmet/enum/result/mini";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { isResolvedAnd, resolved } from "@sekhmet/vow/mini";
 * import { AfterEnd, Registered, unwrapAfterEnd } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * const RAN = resolved(Ok<void, Panic<unknown>>(undefined));
 * assertEquals(isResolvedAnd(unwrapAfterEnd(AfterEnd(RAN)), isOk), true);
 * assertThrows(() => unwrapAfterEnd(Registered(UNREGISTER)), Error, "Registration unwrapAfterEnd failed!");
 * ```
 */
export function unwrapAfterEnd(
	self: Registration,
): Vow<Result<void, Panic<unknown>>> {
	return expectAfterEnd(self, "Registration unwrapAfterEnd failed!");
}

/**
 * Returns how the cleanup's run went of `AfterEnd`, or `fallback` otherwise.
 *
 * @param self The registration to unwrap
 * @param fallback What to return if it is not `AfterEnd`
 * @returns How the cleanup's run went, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOk, Ok } from "@sekhmet/enum/result/mini";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { isResolvedAnd, resolved } from "@sekhmet/vow/mini";
 * import { AfterEnd, Registered, type Registration, unwrapAfterEndOr } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * const RAN = resolved(Ok<void, Panic<unknown>>(undefined));
 * const other: Registration = Registered(UNREGISTER);
 * assertEquals(isResolvedAnd(unwrapAfterEndOr(AfterEnd(RAN), resolved(Ok<void, Panic<unknown>>(undefined))), isOk), true);
 * assertEquals(isResolvedAnd(unwrapAfterEndOr(other, resolved(Ok<void, Panic<unknown>>(undefined))), isOk), true);
 * ```
 */
export function unwrapAfterEndOr(
	self: Registration,
	fallback: Vow<Result<void, Panic<unknown>>>,
): Vow<Result<void, Panic<unknown>>> {
	return match(self)({
		Registered: () => fallback,
		DuringEnd: () => fallback,
		AfterEnd: (value) => value,
	});
}

/**
 * Returns how the cleanup's run went of `AfterEnd`, or computes a stand-in from the registration
 * otherwise.
 *
 * @param self The registration to unwrap
 * @param fallback Computes the stand-in from the registration, if it is not `AfterEnd`
 * @returns How the cleanup's run went, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOk, Ok } from "@sekhmet/enum/result/mini";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { isResolvedAnd, resolved } from "@sekhmet/vow/mini";
 * import { Registered, type Registration, unwrapAfterEndOrElse } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * const other: Registration = Registered(UNREGISTER);
 * assertEquals(isResolvedAnd(unwrapAfterEndOrElse(other, () => resolved(Ok<void, Panic<unknown>>(undefined))), isOk), true);
 * ```
 */
export function unwrapAfterEndOrElse(
	self: Registration,
	fallback: (other: Registration) => Vow<Result<void, Panic<unknown>>>,
): Vow<Result<void, Panic<unknown>>> {
	return match(self)({
		Registered: () => fallback(self),
		DuringEnd: () => fallback(self),
		AfterEnd: (value) => value,
	});
}

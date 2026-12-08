/**
 * Testing a registration: `isRegistered`, `isDuringEnd` and `isAfterEnd`, with an `…And` form for each that holds a value.
 *
 * @module
 */

import type { Unsubscribe } from "@sekhmet/dispatch";
import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import type { Panic } from "@sekhmet/panic/mini";
import type { Vow } from "@sekhmet/vow/mini";
import type { Registration, RegistrationVariants } from "./core.ts";

/**
 * Checks whether a registration is `Registered`: the cleanup waits for the lifetime's end.
 *
 * Narrows the variant, so the function that unregisters it can be read directly.
 *
 * @param self The registration to check
 * @returns Whether it is `Registered`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuringEnd, isRegistered, Registered } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * assertEquals(isRegistered(Registered(UNREGISTER)), true);
 * assertEquals(isRegistered(DuringEnd()), false);
 * ```
 */
export function isRegistered(
	self: Registration,
): self is Enum<Isolate<RegistrationVariants, "Registered">> & Registration {
	return isolate(self, "Registered");
}

/**
 * Checks whether a registration is `Registered` and the function that unregisters it satisfies a
 * predicate.
 *
 * On a registration already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the registration as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The registration to check
 * @param predicate Tests the function that unregisters it
 * @returns Whether it is `Registered` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isRegisteredAnd, Registered } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * assertEquals(isRegisteredAnd(Registered(UNREGISTER), (unregister) => unregister === UNREGISTER), true);
 * ```
 */
export function isRegisteredAnd(
	self: Enum<Isolate<RegistrationVariants, "Registered">> & Registration,
	predicate: (unregister: Unsubscribe) => boolean,
): boolean;
/**
 * Checks whether a registration is `Registered` and the function that unregisters it satisfies a
 * predicate, narrowing the variant when it is: the form for a registration not
 * yet narrowed to `Registered`.
 *
 * @param self The registration to check
 * @param predicate Tests the function that unregisters it
 * @returns Whether it is `Registered` and the predicate holds
 */
export function isRegisteredAnd(
	self: Registration,
	predicate: (unregister: Unsubscribe) => boolean,
): self is Enum<Isolate<RegistrationVariants, "Registered">> & Registration;
export function isRegisteredAnd(
	self: Registration,
	predicate: (unregister: Unsubscribe) => boolean,
): boolean {
	return isolateAnd(self, "Registered", predicate);
}

/**
 * Checks whether a registration is `DuringEnd`: the cleanup joined a teardown already running.
 *
 * @param self The registration to check
 * @returns Whether it is `DuringEnd`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { resolved } from "@sekhmet/vow/mini";
 * import { AfterEnd, DuringEnd, isDuringEnd } from "@sekhmet/lifetime/registration/mini";
 *
 * const RAN = resolved(Ok<void, Panic<unknown>>(undefined));
 * assertEquals(isDuringEnd(DuringEnd()), true);
 * assertEquals(isDuringEnd(AfterEnd(RAN)), false);
 * ```
 */
export function isDuringEnd(
	self: Registration,
): self is Enum<Isolate<RegistrationVariants, "DuringEnd">> & Registration {
	return isolate(self, "DuringEnd");
}

/**
 * Checks whether a registration is `AfterEnd`: the lifetime had ended, so the cleanup ran at once.
 *
 * Narrows the variant, so how the cleanup's run went can be read directly.
 *
 * @param self The registration to check
 * @returns Whether it is `AfterEnd`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { resolved } from "@sekhmet/vow/mini";
 * import { AfterEnd, isAfterEnd, Registered } from "@sekhmet/lifetime/registration/mini";
 *
 * const UNREGISTER = () => true;
 * const RAN = resolved(Ok<void, Panic<unknown>>(undefined));
 * assertEquals(isAfterEnd(AfterEnd(RAN)), true);
 * assertEquals(isAfterEnd(Registered(UNREGISTER)), false);
 * ```
 */
export function isAfterEnd(
	self: Registration,
): self is Enum<Isolate<RegistrationVariants, "AfterEnd">> & Registration {
	return isolate(self, "AfterEnd");
}

/**
 * Checks whether a registration is `AfterEnd` and how the cleanup's run went satisfies a
 * predicate.
 *
 * On a registration already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the registration as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The registration to check
 * @param predicate Tests how the cleanup's run went
 * @returns Whether it is `AfterEnd` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOk, Ok } from "@sekhmet/enum/result/mini";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { isResolvedAnd, resolved } from "@sekhmet/vow/mini";
 * import { AfterEnd, isAfterEndAnd } from "@sekhmet/lifetime/registration/mini";
 *
 * const RAN = resolved(Ok<void, Panic<unknown>>(undefined));
 * assertEquals(isAfterEndAnd(AfterEnd(RAN), (ran) => isResolvedAnd(ran, isOk)), true);
 * ```
 */
export function isAfterEndAnd(
	self: Enum<Isolate<RegistrationVariants, "AfterEnd">> & Registration,
	predicate: (ran: Vow<Result<void, Panic<unknown>>>) => boolean,
): boolean;
/**
 * Checks whether a registration is `AfterEnd` and how the cleanup's run went satisfies a
 * predicate, narrowing the variant when it is: the form for a registration not
 * yet narrowed to `AfterEnd`.
 *
 * @param self The registration to check
 * @param predicate Tests how the cleanup's run went
 * @returns Whether it is `AfterEnd` and the predicate holds
 */
export function isAfterEndAnd(
	self: Registration,
	predicate: (ran: Vow<Result<void, Panic<unknown>>>) => boolean,
): self is Enum<Isolate<RegistrationVariants, "AfterEnd">> & Registration;
export function isAfterEndAnd(
	self: Registration,
	predicate: (ran: Vow<Result<void, Panic<unknown>>>) => boolean,
): boolean {
	return isolateAnd(self, "AfterEnd", predicate);
}

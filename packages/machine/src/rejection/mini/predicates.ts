/**
 * Testing a rejection: `isUnhandled`, `isRefused` and `isStale`, each with
 * an `…And` form that also tests what it names.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { SomeSpec } from "../../spec.ts";
import type {
	RefusedEvent,
	Rejection,
	RejectionVariants,
	StaleEvent,
	UnhandledEvent,
} from "./core.ts";

/**
 * Checks whether the current state had no handler for the event.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @template M The machine's spec
 * @param self The rejection to check
 * @returns Whether it is `Unhandled`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { isUnhandled, Unhandled } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>>;
 *
 * assertEquals(isUnhandled(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") })), true);
 * ```
 */
export function isUnhandled<M extends SomeSpec>(
	self: Rejection<M>,
): self is Enum<Isolate<RejectionVariants<M>, "Unhandled">> & Rejection<M> {
	return isolate(self, "Unhandled");
}

/**
 * Checks whether the current state had no handler for the event, and what
 * it names satisfies a predicate.
 *
 * On a rejection already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the rejection as it was instead
 * of collapsing it to `never` in the false branch; otherwise it narrows
 * the variant, as the guard below does.
 *
 * @template M The machine's spec
 * @param self The rejection to check
 * @param predicate Tests the state and the event
 * @returns Whether it is `Unhandled` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, type Split, unionKinds } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { isUnhandledAnd, Unhandled } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>>;
 *
 * const rejection = Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") });
 * assertEquals(isUnhandledAnd(rejection, ({ state }) => unionKinds(state) === "Off"), true);
 * ```
 */
export function isUnhandledAnd<M extends SomeSpec>(
	self: Enum<Isolate<RejectionVariants<M>, "Unhandled">> & Rejection<M>,
	predicate: (unhandled: UnhandledEvent<M>) => boolean,
): boolean;
/**
 * Checks whether a rejection is `Unhandled`, and what it names satisfies a
 * predicate, narrowing the variant when it is: the form for a rejection
 * not yet narrowed to `Unhandled`.
 *
 * @template M The machine's spec
 * @param self The rejection to check
 * @param predicate Tests the state and the event
 * @returns Whether it is `Unhandled` and the predicate holds
 */
export function isUnhandledAnd<M extends SomeSpec>(
	self: Rejection<M>,
	predicate: (unhandled: UnhandledEvent<M>) => boolean,
): self is Enum<Isolate<RejectionVariants<M>, "Unhandled">> & Rejection<M>;
export function isUnhandledAnd<M extends SomeSpec>(
	self: Rejection<M>,
	predicate: (unhandled: UnhandledEvent<M>) => boolean,
): boolean {
	return isolateAnd(self, "Unhandled", predicate);
}

/**
 * Checks whether the current state's handler refused the event.
 *
 * Narrows the variant, so what it names, and why, can be read directly.
 *
 * @template M The machine's spec
 * @param self The rejection to check
 * @returns Whether it is `Refused`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { isRefused, Unhandled } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>>;
 *
 * assertEquals(isRefused(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") })), false);
 * ```
 */
export function isRefused<M extends SomeSpec>(
	self: Rejection<M>,
): self is Enum<Isolate<RejectionVariants<M>, "Refused">> & Rejection<M> {
	return isolate(self, "Refused");
}

/**
 * Checks whether the current state's handler refused the event, and what
 * it names (with the refusal) satisfies a predicate.
 *
 * On a rejection already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the rejection as it was instead
 * of collapsing it to `never` in the false branch; otherwise it narrows
 * the variant, as the guard below does.
 *
 * @template M The machine's spec
 * @param self The rejection to check
 * @param predicate Tests the state, the event and the refusal
 * @returns Whether it is `Refused` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { isRefusedAnd, Refused } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>, { On: "toggle"; Off: "toggle" }, "burnt out">;
 *
 * const rejection = Refused<Lamp>({ state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" });
 * assertEquals(isRefusedAnd(rejection, ({ refusal }) => refusal === "burnt out"), true);
 * ```
 */
export function isRefusedAnd<M extends SomeSpec>(
	self: Enum<Isolate<RejectionVariants<M>, "Refused">> & Rejection<M>,
	predicate: (refused: RefusedEvent<M>) => boolean,
): boolean;
/**
 * Checks whether a rejection is `Refused`, and what it names satisfies a
 * predicate, narrowing the variant when it is: the form for a rejection
 * not yet narrowed to `Refused`.
 *
 * @template M The machine's spec
 * @param self The rejection to check
 * @param predicate Tests the state, the event and the refusal
 * @returns Whether it is `Refused` and the predicate holds
 */
export function isRefusedAnd<M extends SomeSpec>(
	self: Rejection<M>,
	predicate: (refused: RefusedEvent<M>) => boolean,
): self is Enum<Isolate<RejectionVariants<M>, "Refused">> & Rejection<M>;
export function isRefusedAnd<M extends SomeSpec>(
	self: Rejection<M>,
	predicate: (refused: RefusedEvent<M>) => boolean,
): boolean {
	return isolateAnd(self, "Refused", predicate);
}

/**
 * Checks whether the event was sent from a snapshot the machine had left.
 *
 * Narrows the variant, so both snapshots and the event can be read
 * directly.
 *
 * @template M The machine's spec
 * @param self The rejection to check
 * @returns Whether it is `Stale`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { isStale, Stale } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>>;
 *
 * assertEquals(isStale(Stale<Lamp>({ expected: new Enum("Off"), state: new Enum("On"), event: new Enum("toggle") })), true);
 * ```
 */
export function isStale<M extends SomeSpec>(
	self: Rejection<M>,
): self is Enum<Isolate<RejectionVariants<M>, "Stale">> & Rejection<M> {
	return isolate(self, "Stale");
}

/**
 * Checks whether the event was sent from a snapshot the machine had left,
 * and what it names satisfies a predicate.
 *
 * On a rejection already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves the rejection as it was instead
 * of collapsing it to `never` in the false branch; otherwise it narrows
 * the variant, as the guard below does.
 *
 * @template M The machine's spec
 * @param self The rejection to check
 * @param predicate Tests both snapshots and the event
 * @returns Whether it is `Stale` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, type Split, unionKinds } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { isStaleAnd, Stale } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>>;
 *
 * const rejection = Stale<Lamp>({ expected: new Enum("Off"), state: new Enum("On"), event: new Enum("toggle") });
 * assertEquals(isStaleAnd(rejection, ({ state }) => unionKinds(state) === "On"), true);
 * ```
 */
export function isStaleAnd<M extends SomeSpec>(
	self: Enum<Isolate<RejectionVariants<M>, "Stale">> & Rejection<M>,
	predicate: (stale: StaleEvent<M>) => boolean,
): boolean;
/**
 * Checks whether a rejection is `Stale`, and what it names satisfies a
 * predicate, narrowing the variant when it is: the form for a rejection
 * not yet narrowed to `Stale`.
 *
 * @template M The machine's spec
 * @param self The rejection to check
 * @param predicate Tests both snapshots and the event
 * @returns Whether it is `Stale` and the predicate holds
 */
export function isStaleAnd<M extends SomeSpec>(
	self: Rejection<M>,
	predicate: (stale: StaleEvent<M>) => boolean,
): self is Enum<Isolate<RejectionVariants<M>, "Stale">> & Rejection<M>;
export function isStaleAnd<M extends SomeSpec>(
	self: Rejection<M>,
	predicate: (stale: StaleEvent<M>) => boolean,
): boolean {
	return isolateAnd(self, "Stale", predicate);
}

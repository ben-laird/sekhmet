/**
 * Getting a value out of a Rejection: for `Unhandled`, `Refused`, `Stale`, `expect…` and
 * `unwrap…` return what it holds and panic otherwise, and `unwrap…Or` and
 * `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type { SomeSpec } from "../../spec.ts";
import type {
	RefusedEvent,
	Rejection,
	StaleEvent,
	UnhandledEvent,
} from "./core.ts";

/**
 * Returns the unhandled event of `Unhandled`, or panics with `message` otherwise.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Unhandled`
 * @returns The unhandled event
 * @throws {Panic} with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectUnhandled, Stale, Unhandled } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(expectUnhandled(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") }), "must be Unhandled"), { state: new Enum("Off"), event: new Enum("toggle") });
 * assertThrows(() => expectUnhandled(Stale<Lamp>({ expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") }), "must be Unhandled"), Panic, "must be Unhandled");
 * ```
 */
export function expectUnhandled<M extends SomeSpec>(
	self: Rejection<M>,
	message: string,
): UnhandledEvent<M> {
	assertIsolated(self, "Unhandled", message);

	return union(self);
}

/**
 * Returns the unhandled event of `Unhandled`, or panics otherwise. Prefer
 * {@linkcode expectUnhandled}, whose message says why it should be `Unhandled`.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @returns The unhandled event
 * @throws {Panic} with message "Rejection unwrapUnhandled failed!", and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Stale, Unhandled, unwrapUnhandled } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(unwrapUnhandled(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") })), { state: new Enum("Off"), event: new Enum("toggle") });
 * assertThrows(() => unwrapUnhandled(Stale<Lamp>({ expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") })), Panic, "Rejection unwrapUnhandled failed!");
 * ```
 */
export function unwrapUnhandled<M extends SomeSpec>(
	self: Rejection<M>,
): UnhandledEvent<M> {
	return expectUnhandled(self, "Rejection unwrapUnhandled failed!");
}

/**
 * Returns the unhandled event of `Unhandled`, or `fallback` otherwise.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @param fallback The unhandled event to return if it is not `Unhandled`
 * @returns The unhandled event, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Stale, Unhandled, unwrapUnhandledOr } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(unwrapUnhandledOr(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") }), { state: new Enum("On"), event: new Enum("toggle") }), { state: new Enum("Off"), event: new Enum("toggle") });
 * assertEquals(unwrapUnhandledOr(Stale<Lamp>({ expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") }), { state: new Enum("On"), event: new Enum("toggle") }), { state: new Enum("On"), event: new Enum("toggle") });
 * ```
 */
export function unwrapUnhandledOr<M extends SomeSpec>(
	self: Rejection<M>,
	fallback: UnhandledEvent<M>,
): UnhandledEvent<M> {
	return match(self)({
		Unhandled: (value) => value,
		Refused: () => fallback,
		Stale: () => fallback,
	});
}

/**
 * Returns the unhandled event of `Unhandled`, or computes one from the value
 * otherwise.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @param fallback Computes the unhandled event from the value, if it is not `Unhandled`
 * @returns The unhandled event, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Stale, Unhandled, unwrapUnhandledOrElse } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(unwrapUnhandledOrElse(Stale<Lamp>({ expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") }), () => ({ state: new Enum("On"), event: new Enum("toggle") })), { state: new Enum("On"), event: new Enum("toggle") });
 * ```
 */
export function unwrapUnhandledOrElse<M extends SomeSpec>(
	self: Rejection<M>,
	fallback: (other: Rejection<M>) => UnhandledEvent<M>,
): UnhandledEvent<M> {
	return match(self)({
		Unhandled: (value) => value,
		Refused: () => fallback(self),
		Stale: () => fallback(self),
	});
}

/**
 * Returns the refused event of `Refused`, or panics with `message` otherwise.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Refused`
 * @returns The refused event
 * @throws {Panic} with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectRefused, Refused, Unhandled } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(expectRefused(Refused<Lamp>({ state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" }), "must be Refused"), { state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" });
 * assertThrows(() => expectRefused(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") }), "must be Refused"), Panic, "must be Refused");
 * ```
 */
export function expectRefused<M extends SomeSpec>(
	self: Rejection<M>,
	message: string,
): RefusedEvent<M> {
	assertIsolated(self, "Refused", message);

	return union(self);
}

/**
 * Returns the refused event of `Refused`, or panics otherwise. Prefer
 * {@linkcode expectRefused}, whose message says why it should be `Refused`.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @returns The refused event
 * @throws {Panic} with message "Rejection unwrapRefused failed!", and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Refused, Unhandled, unwrapRefused } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(unwrapRefused(Refused<Lamp>({ state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" })), { state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" });
 * assertThrows(() => unwrapRefused(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") })), Panic, "Rejection unwrapRefused failed!");
 * ```
 */
export function unwrapRefused<M extends SomeSpec>(
	self: Rejection<M>,
): RefusedEvent<M> {
	return expectRefused(self, "Rejection unwrapRefused failed!");
}

/**
 * Returns the refused event of `Refused`, or `fallback` otherwise.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @param fallback The refused event to return if it is not `Refused`
 * @returns The refused event, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Refused, Unhandled, unwrapRefusedOr } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(unwrapRefusedOr(Refused<Lamp>({ state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" }), { state: new Enum("On"), event: new Enum("toggle"), refusal: "burnt out" }), { state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" });
 * assertEquals(unwrapRefusedOr(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") }), { state: new Enum("On"), event: new Enum("toggle"), refusal: "burnt out" }), { state: new Enum("On"), event: new Enum("toggle"), refusal: "burnt out" });
 * ```
 */
export function unwrapRefusedOr<M extends SomeSpec>(
	self: Rejection<M>,
	fallback: RefusedEvent<M>,
): RefusedEvent<M> {
	return match(self)({
		Unhandled: () => fallback,
		Refused: (value) => value,
		Stale: () => fallback,
	});
}

/**
 * Returns the refused event of `Refused`, or computes one from the value
 * otherwise.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @param fallback Computes the refused event from the value, if it is not `Refused`
 * @returns The refused event, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type RefusedEvent, Unhandled, unwrapRefusedOrElse } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(unwrapRefusedOrElse(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") }), (): RefusedEvent<Lamp> => ({ state: new Enum("On"), event: new Enum("toggle"), refusal: "burnt out" })), { state: new Enum("On"), event: new Enum("toggle"), refusal: "burnt out" });
 * ```
 */
export function unwrapRefusedOrElse<M extends SomeSpec>(
	self: Rejection<M>,
	fallback: (other: Rejection<M>) => RefusedEvent<M>,
): RefusedEvent<M> {
	return match(self)({
		Unhandled: () => fallback(self),
		Refused: (value) => value,
		Stale: () => fallback(self),
	});
}

/**
 * Returns the stale event of `Stale`, or panics with `message` otherwise.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Stale`
 * @returns The stale event
 * @throws {Panic} with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectStale, Stale, Unhandled } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(expectStale(Stale<Lamp>({ expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") }), "must be Stale"), { expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") });
 * assertThrows(() => expectStale(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") }), "must be Stale"), Panic, "must be Stale");
 * ```
 */
export function expectStale<M extends SomeSpec>(
	self: Rejection<M>,
	message: string,
): StaleEvent<M> {
	assertIsolated(self, "Stale", message);

	return union(self);
}

/**
 * Returns the stale event of `Stale`, or panics otherwise. Prefer
 * {@linkcode expectStale}, whose message says why it should be `Stale`.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @returns The stale event
 * @throws {Panic} with message "Rejection unwrapStale failed!", and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Stale, Unhandled, unwrapStale } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(unwrapStale(Stale<Lamp>({ expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") })), { expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") });
 * assertThrows(() => unwrapStale(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") })), Panic, "Rejection unwrapStale failed!");
 * ```
 */
export function unwrapStale<M extends SomeSpec>(
	self: Rejection<M>,
): StaleEvent<M> {
	return expectStale(self, "Rejection unwrapStale failed!");
}

/**
 * Returns the stale event of `Stale`, or `fallback` otherwise.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @param fallback The stale event to return if it is not `Stale`
 * @returns The stale event, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Stale, Unhandled, unwrapStaleOr } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(unwrapStaleOr(Stale<Lamp>({ expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") }), { expected: new Enum("Off"), state: new Enum("On"), event: new Enum("toggle") }), { expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") });
 * assertEquals(unwrapStaleOr(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") }), { expected: new Enum("Off"), state: new Enum("On"), event: new Enum("toggle") }), { expected: new Enum("Off"), state: new Enum("On"), event: new Enum("toggle") });
 * ```
 */
export function unwrapStaleOr<M extends SomeSpec>(
	self: Rejection<M>,
	fallback: StaleEvent<M>,
): StaleEvent<M> {
	return match(self)({
		Unhandled: () => fallback,
		Refused: () => fallback,
		Stale: (value) => value,
	});
}

/**
 * Returns the stale event of `Stale`, or computes one from the value
 * otherwise.
 *
 * @template M The machine's spec
 * @param self The value to unwrap
 * @param fallback Computes the stale event from the value, if it is not `Stale`
 * @returns The stale event, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Stale, Unhandled, unwrapStaleOrElse } from "@sekhmet/machine/rejection/mini";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Lamp = Spec<
 * 	Split<{ On: []; Off: [] }>,
 * 	Split<{ toggle: [] }>,
 * 	{ On: "toggle"; Off: "toggle" },
 * 	"burnt out"
 * >;
 *
 * assertEquals(unwrapStaleOrElse(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") }), () => ({ expected: new Enum("Off"), state: new Enum("On"), event: new Enum("toggle") })), { expected: new Enum("Off"), state: new Enum("On"), event: new Enum("toggle") });
 * ```
 */
export function unwrapStaleOrElse<M extends SomeSpec>(
	self: Rejection<M>,
	fallback: (other: Rejection<M>) => StaleEvent<M>,
): StaleEvent<M> {
	return match(self)({
		Unhandled: () => fallback(self),
		Refused: () => fallback(self),
		Stale: (value) => value,
	});
}

/**
 * Reading a rejection: `rejectedState` and `rejectedEvent`, which every
 * variant names; `refusal`, which only `Refused` holds; and `unhandled`,
 * `refused` and `stale`, each variant's whole payload as an `Option`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Event, Refusal, SomeSpec, State } from "../../spec.ts";
import type {
	RefusedEvent,
	Rejection,
	StaleEvent,
	UnhandledEvent,
} from "./core.ts";

/**
 * The state that rejected the event: the snapshot the machine held when
 * the event's turn came.
 *
 * @template M The machine's spec
 * @param self The rejection to read
 * @returns The snapshot that rejected the event
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, type Split, unionKinds } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { rejectedState, Unhandled } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>>;
 *
 * const rejection = Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") });
 * assertEquals(unionKinds(rejectedState(rejection)), "Off");
 * ```
 */
export function rejectedState<M extends SomeSpec>(
	self: Rejection<M>,
): State<M> {
	return match(self)({
		Unhandled: ({ state }) => state,
		Refused: ({ state }) => state,
		Stale: ({ state }) => state,
	});
}

/**
 * The event the machine did not take.
 *
 * @template M The machine's spec
 * @param self The rejection to read
 * @returns The rejected event
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, type Split, unionKinds } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { rejectedEvent, Unhandled } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>>;
 *
 * const rejection = Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") });
 * assertEquals(unionKinds(rejectedEvent(rejection)), "toggle");
 * ```
 */
export function rejectedEvent<M extends SomeSpec>(
	self: Rejection<M>,
): Event<M> {
	return match(self)({
		Unhandled: ({ event }) => event,
		Refused: ({ event }) => event,
		Stale: ({ event }) => event,
	});
}

/**
 * Why the handler refused the event, if it did.
 *
 * @template M The machine's spec
 * @param self The rejection to read
 * @returns `Some(refusal)` for `Refused`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { Refused, refusal } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>, { On: "toggle"; Off: "toggle" }, "burnt out">;
 *
 * const rejection = Refused<Lamp>({ state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" });
 * assertEquals(unwrap(refusal(rejection)), "burnt out");
 * ```
 */
export function refusal<M extends SomeSpec>(
	self: Rejection<M>,
): Option<Refusal<M>> {
	return match(self)({
		Unhandled: () => None<Refusal<M>>(),
		Refused: (refused) => Some(refused.refusal),
		Stale: () => None<Refusal<M>>(),
	});
}

/**
 * The state that had no handler, and the event, if it is `Unhandled`: `Some` of its unhandled event for `Unhandled`, else `None`.
 *
 * @template M The machine's spec
 * @param self The value to read
 * @returns `Some(unhandled)` for `Unhandled`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Stale, unhandled, Unhandled } from "@sekhmet/machine/rejection/mini";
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
 * assertEquals(unwrap(unhandled(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") }))), { state: new Enum("Off"), event: new Enum("toggle") });
 * assertEquals(isNone(unhandled(Stale<Lamp>({ expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") }))), true);
 * ```
 */
export function unhandled<M extends SomeSpec>(
	self: Rejection<M>,
): Option<UnhandledEvent<M>> {
	return match(self)({
		Unhandled: (value) => Some(value),
		Refused: () => None<UnhandledEvent<M>>(),
		Stale: () => None<UnhandledEvent<M>>(),
	});
}

/**
 * The state whose handler refused, the event and why, if it is `Refused`: `Some` of its refused event for `Refused`, else `None`.
 *
 * @template M The machine's spec
 * @param self The value to read
 * @returns `Some(refused)` for `Refused`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { refused, Refused, Unhandled } from "@sekhmet/machine/rejection/mini";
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
 * assertEquals(unwrap(refused(Refused<Lamp>({ state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" }))), { state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" });
 * assertEquals(isNone(refused(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") }))), true);
 * ```
 */
export function refused<M extends SomeSpec>(
	self: Rejection<M>,
): Option<RefusedEvent<M>> {
	return match(self)({
		Unhandled: () => None<RefusedEvent<M>>(),
		Refused: (value) => Some(value),
		Stale: () => None<RefusedEvent<M>>(),
	});
}

/**
 * The snapshot the event was sent from, the one the machine held, and the event, if it is `Stale`: `Some` of its stale event for `Stale`, else `None`.
 *
 * @template M The machine's spec
 * @param self The value to read
 * @returns `Some(stale)` for `Stale`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Stale, stale, Unhandled } from "@sekhmet/machine/rejection/mini";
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
 * assertEquals(unwrap(stale(Stale<Lamp>({ expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") }))), { expected: new Enum("On"), state: new Enum("Off"), event: new Enum("toggle") });
 * assertEquals(isNone(stale(Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") }))), true);
 * ```
 */
export function stale<M extends SomeSpec>(
	self: Rejection<M>,
): Option<StaleEvent<M>> {
	return match(self)({
		Unhandled: () => None<StaleEvent<M>>(),
		Refused: () => None<StaleEvent<M>>(),
		Stale: (value) => Some(value),
	});
}

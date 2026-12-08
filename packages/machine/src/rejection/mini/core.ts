/**
 * The {@linkcode Rejection} class, what each of its variants names
 * ({@linkcode UnhandledEvent}, {@linkcode RefusedEvent},
 * {@linkcode StaleEvent}), and its `Unhandled`, `Refused` and `Stale`
 * constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { Event, Refusal, SomeSpec, State } from "../../spec.ts";

/** An event the current state has no handler for. */
export interface UnhandledEvent<M extends SomeSpec> {
	/** The state that rejected the event */
	readonly state: State<M>;
	/** The event it rejected */
	readonly event: Event<M>;
}

/** An event the current state's handler refused. */
export interface RefusedEvent<M extends SomeSpec> {
	/** The state whose handler refused the event */
	readonly state: State<M>;
	/** The event it refused */
	readonly event: Event<M>;
	/** Why the handler refused it */
	readonly refusal: Refusal<M>;
}

/** An event sent from a snapshot the machine has since left. */
export interface StaleEvent<M extends SomeSpec> {
	/** The snapshot the event was sent from */
	readonly expected: State<M>;
	/** The snapshot the machine held when the event's turn came */
	readonly state: State<M>;
	/** The event */
	readonly event: Event<M>;
}

/**
 * The variants of a {@linkcode Rejection}, for type-level work on them.
 *
 * @template M The machine's spec
 */
type Variants<M extends SomeSpec> = Split<{
	/** The current state has no handler for the event. */
	Unhandled: [unhandled: UnhandledEvent<M>];
	/** The current state's handler refused the event. */
	Refused: [refused: RefusedEvent<M>];
	/** The event was sent from a snapshot the machine has left. */
	Stale: [stale: StaleEvent<M>];
}>;

export type { Variants as RejectionVariants };

/**
 * Why a machine did not take an event; its state is unchanged.
 * `Unhandled` when the current state has no handler for the event (a
 * terminal state has none at all), `Refused` when its handler returned
 * `Err`, and `Stale` when the event was sent from a snapshot the machine
 * has since left. Each names the state that rejected the event, and the
 * event.
 *
 * A rejection is a plain value, so it is covariant in its spec.
 *
 * @template M The machine's spec
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, match, type Split, unionKinds } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { Unhandled } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>>;
 *
 * const rejection = Unhandled<Lamp>({
 * 	state: new Enum("Off"),
 * 	event: new Enum("toggle"),
 * });
 * const said = match(rejection)({
 * 	Unhandled: ({ state, event }) => {
 * 		return `${unionKinds(state)} has no handler for ${unionKinds(event)}`;
 * 	},
 * 	Refused: ({ refusal }) => `refused: ${refusal}`,
 * 	Stale: () => "stale",
 * });
 *
 * assertEquals(said, "Off has no handler for toggle");
 * ```
 */
export class Rejection<out M extends SomeSpec> extends Enum<Variants<M>> {}

/**
 * A rejection of an event the current state has no handler for.
 *
 * @template M The machine's spec
 * @param unhandled The state that rejected the event, and the event
 * @returns The `Unhandled` rejection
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
 * const rejection = Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") });
 * assertEquals(isUnhandled(rejection), true);
 * ```
 */
export function Unhandled<M extends SomeSpec>(
	unhandled: UnhandledEvent<M>,
): Rejection<M> {
	return new Rejection<M>("Unhandled", unhandled);
}

/**
 * A rejection of an event the current state's handler refused.
 *
 * @template M The machine's spec
 * @param refused The state whose handler refused the event, the event, and
 *   why
 * @returns The `Refused` rejection
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, type Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { isRefused, Refused } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>, { On: "toggle"; Off: "toggle" }, "burnt out">;
 *
 * const rejection = Refused<Lamp>({ state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" });
 * assertEquals(isRefused(rejection), true);
 * ```
 */
export function Refused<M extends SomeSpec>(
	refused: RefusedEvent<M>,
): Rejection<M> {
	return new Rejection<M>("Refused", refused);
}

/**
 * A rejection of an event sent from a snapshot the machine has since left.
 *
 * @template M The machine's spec
 * @param stale The snapshot the event was sent from, the one the machine
 *   held, and the event
 * @returns The `Stale` rejection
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
 * const rejection = Stale<Lamp>({ expected: new Enum("Off"), state: new Enum("On"), event: new Enum("toggle") });
 * assertEquals(isStale(rejection), true);
 * ```
 */
export function Stale<M extends SomeSpec>(stale: StaleEvent<M>): Rejection<M> {
	return new Rejection<M>("Stale", stale);
}

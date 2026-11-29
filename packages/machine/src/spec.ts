/**
 * The type-level vocabulary of a machine: its {@linkcode Spec} (states,
 * events, what each state accepts, and why a handler may refuse), the
 * snapshots and events it names ({@linkcode State}, {@linkcode Event}),
 * and its {@linkcode Table} of handlers.
 *
 * @module
 */

import type { Enum, Kinds, SomeVariant } from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";

/**
 * Which events each state accepts: a state kind maps to the union of the
 * event kinds it has a handler for. A state that maps to `never` accepts
 * nothing: it is **terminal**.
 *
 * @template S The state variants
 * @template E The event variants
 */
export type Accepts<S extends SomeVariant, E extends SomeVariant> = {
	readonly [K in Kinds<S>]: Kinds<E>;
};

/**
 * Everything a machine's types are made of, bundled so they travel as one
 * type parameter: `Machine<Spec<…>>`, `Table<Spec<…>>`.
 *
 * @template S The state variants (`Split<{ … }>`)
 * @template E The event variants
 * @template A What each state accepts; by default, every state accepts
 *   every event (a complete table)
 * @template R Why a handler may refuse an event it accepts; by default,
 *   handlers never refuse
 *
 * @example
 * ```ts
 * import type { Split } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 *
 * type Door = Spec<
 * 	Split<{ Open: []; Closed: []; Locked: [] }>,
 * 	Split<{ open: []; close: []; lock: [] }>,
 * 	{ Open: "close"; Closed: "open" | "lock"; Locked: never }
 * >;
 * ```
 */
export interface Spec<
	S extends SomeVariant,
	E extends SomeVariant,
	A extends Accepts<S, E> = Accepts<S, E>,
	R = never,
> {
	/** The state variants */
	readonly state: S;
	/** The event variants */
	readonly event: E;
	/** What each state accepts */
	readonly accepts: A;
	/** Why a handler may refuse */
	readonly refusal: R;
}

/** The widest {@linkcode Spec}: every machine's spec is one. */
export type SomeSpec = Spec<
	SomeVariant,
	SomeVariant,
	Accepts<SomeVariant, SomeVariant>,
	unknown
>;

/** The kinds of a spec's states. */
export type StateKind<M extends SomeSpec> = Kinds<M["state"]>;

/** The kinds of a spec's events. */
export type EventKind<M extends SomeSpec> = Kinds<M["event"]>;

/**
 * A state snapshot: an immutable enum of the spec's states. A machine never
 * changes a snapshot; a transition replaces it, so narrowing one is always
 * sound.
 */
export type State<M extends SomeSpec> = Enum<M["state"]>;

/** A state snapshot narrowed to the kinds `K`. */
export type StateOf<M extends SomeSpec, K extends StateKind<M>> = Enum<
	M["state"] & SomeVariant<K>
>;

/** An event: an immutable enum of the spec's events. */
export type Event<M extends SomeSpec> = Enum<M["event"]>;

/** An event narrowed to the kinds `J`. */
export type EventOf<M extends SomeSpec, J extends EventKind<M>> = Enum<
	M["event"] & SomeVariant<J>
>;

/** The event kinds a state of kind `K` accepts. */
export type Accepted<M extends SomeSpec, K extends StateKind<M>> = Extract<
	M["accepts"][K],
	EventKind<M>
>;

/**
 * The event kinds every one of the states `K` accepts. For one kind it is
 * {@linkcode Accepted}; for a union of kinds (a snapshot not yet narrowed),
 * it is what they have in common.
 */
export type AcceptedByAll<M extends SomeSpec, K extends StateKind<M>> = Exclude<
	EventKind<M>,
	K extends unknown ? Exclude<EventKind<M>, Accepted<M, K>> : never
>;

/** The state kinds that accept nothing. */
export type Terminal<M extends SomeSpec> = {
	[K in StateKind<M>]: [Accepted<M, K>] extends [never] ? K : never;
}[StateKind<M>];

/** Why a handler refused an event its state accepts. */
export type Refusal<M extends SomeSpec> = M["refusal"];

/**
 * Work that may be synchronous or not: the value, or a promise of it.
 */
export type MaybePromise<T> = T | PromiseLike<T>;

/**
 * An event arriving at a state: what a {@linkcode Handler} is given, the
 * snapshot and the event each narrowed to its kind, and the generation the
 * machine is at while it holds that snapshot.
 */
export interface Arrival<
	M extends SomeSpec,
	out K extends StateKind<M>,
	out J extends EventKind<M>,
> {
	/** The current snapshot, narrowed to the handler's state kind */
	readonly state: StateOf<M, K>;
	/** The event, narrowed to the handler's event kind */
	readonly event: EventOf<M, J>;
	/**
	 * The machine's generation while it holds `state`: the transition's
	 * `fromGeneration`, so `generation + 1` is the one an `Ok` moves it to
	 */
	readonly generation: number;
}

/**
 * How a state of kind `K` handles an event of kind `J`: `Ok(next)` moves
 * the machine to `next`, `Err(refusal)` leaves it where it is. It may be
 * synchronous or return a promise; a throw or a rejection is a panic.
 */
export type Handler<
	M extends SomeSpec,
	K extends StateKind<M>,
	J extends EventKind<M>,
> = (arrival: Arrival<M, K, J>) => MaybePromise<Result<State<M>, Refusal<M>>>;

/** A state's handlers: one for each event kind it accepts, and no others. */
export type Row<M extends SomeSpec, K extends StateKind<M>> = {
	readonly [J in Accepted<M, K>]: Handler<M, K, J>;
};

/**
 * A machine's transition table: a {@linkcode Row} for every state kind,
 * keyed by state kind, then by event kind. A terminal state's row is `{}`.
 *
 * @example
 * ```ts
 * import type { Split } from "@sekhmet/enum/core/mini";
 * import { Enum } from "@sekhmet/enum/core/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import type { Spec, Table } from "@sekhmet/machine";
 *
 * type Door = Spec<
 * 	Split<{ Open: []; Closed: [] }>,
 * 	Split<{ open: []; close: [] }>,
 * 	{ Open: "close"; Closed: "open" }
 * >;
 *
 * const table: Table<Door> = {
 * 	Open: { close: () => Ok(new Enum("Closed")) },
 * 	Closed: { open: () => Ok(new Enum("Open")) },
 * };
 * ```
 */
export type Table<M extends SomeSpec> = {
	readonly [K in StateKind<M>]: Row<M, K>;
};

/**
 * {@linkcode Machine}: the readable side of a state machine, and
 * {@linkcode machineWithWriter}, which makes one together with the
 * {@linkcode Writer} that moves it.
 *
 * @module
 */

import type { PanicBoundary } from "@sekhmet/panic/mini/runtime";
import { Engine } from "./engine.ts";
import type { SomeSpec, State, Table } from "./spec.ts";
import type { Writer } from "./writer.ts";

/** What a machine is built from. */
export interface MachineOptions<M extends SomeSpec> {
	/** The snapshot the machine starts in */
	readonly initial: State<M>;
	/** How each state handles each event it accepts */
	readonly table: Table<M>;
	/**
	 * The boundary handlers run under: a throw or rejection is a panic,
	 * reported to its hook once and settled as `Panicked`
	 */
	readonly panics: PanicBoundary;
	/** Receives the machine's writer, once, as the machine is made */
	readonly withWriter: (writer: Writer<M>) => void;
}

/**
 * A state machine, as anyone may see it: the snapshot of the state it is
 * in, and whether it is busy or terminal. It can't be written through: the
 * {@linkcode Writer} that moves it is handed out once, when it is made,
 * so no view of a machine, however it is typed, can send it an event.
 *
 * The machine is covariant in its spec, since it only reads: a
 * `Machine<Narrow>` is a `Machine<Wide>`, as a `Vow<Narrow>` is a
 * `Vow<Wide>`. Its writer stays invariant. Its snapshots are covariant
 * enums that never change, so narrowing one is always sound.
 *
 * @template M The machine's {@linkcode Spec}
 *
 * @example
 * ```ts
 * import { Enum, type Split, unionKinds } from "@sekhmet/enum/core/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Machine, type Spec, type Writer } from "@sekhmet/machine";
 * import { assertEquals } from "@std/assert";
 *
 * type Door = Spec<
 * 	Split<{ Open: []; Closed: [] }>,
 * 	Split<{ open: []; close: [] }>,
 * 	{ Open: "close"; Closed: "open" }
 * >;
 *
 * let writer: Writer<Door> | undefined;
 * const door = new Machine<Door>({
 * 	initial: new Enum("Closed"),
 * 	table: {
 * 		Open: { close: () => Ok(new Enum("Closed")) },
 * 		Closed: { open: () => Ok(new Enum("Open")) },
 * 	},
 * 	panics: definePanicRuntime(),
 * 	withWriter: (handed) => {
 * 		writer = handed;
 * 	},
 * });
 *
 * writer?.send(new Enum("open"));
 * assertEquals(unionKinds(door.state()), "Open");
 * ```
 */
export class Machine<out M extends SomeSpec> {
	// Only reads: holding the engine itself would make the machine invariant,
	// since its table takes the spec in parameter position.
	readonly #reads: Reads<M>;

	/**
	 * A machine in its initial state; `withWriter` receives its writer.
	 *
	 * @param options The initial snapshot, the table, the panic boundary and
	 *   the writer's receiver
	 */
	constructor({ initial, table, panics, withWriter }: MachineOptions<M>) {
		const engine = new Engine<M>({ initial, table, panics });
		this.#reads = {
			state: () => engine.state(),
			generation: () => engine.generation(),
			isBusy: () => engine.isBusy(),
			isTerminal: () => engine.isTerminal(),
		};
		withWriter(engine.writer());
	}

	/**
	 * The current snapshot. It never changes: a transition replaces it, so a
	 * snapshot narrowed with a type guard stays narrowed.
	 *
	 * @returns The snapshot the machine holds now
	 */
	state(): State<M> {
		return this.#reads.state();
	}

	/**
	 * How many transitions the machine has made: `0` in its initial state,
	 * and one more for every transition, self-transitions included. A
	 * rejection or a panic leaves it as it was. Record it when work starts
	 * to tell later whether the machine has moved since; the snapshot itself
	 * stays a plain enum.
	 *
	 * @returns The generation of the snapshot the machine holds now
	 */
	generation(): number {
		return this.#reads.generation();
	}

	/**
	 * Whether an event is being handled: an async handler in flight, or a
	 * send made from inside a handler or a send's dependent.
	 *
	 * @returns `true` while the machine is handling an event
	 */
	isBusy(): boolean {
		return this.#reads.isBusy();
	}

	/**
	 * Whether the current state is terminal: it accepts no event, so every
	 * later send is `Unhandled`.
	 *
	 * @returns `true` when the current state's row is empty
	 */
	isTerminal(): boolean {
		return this.#reads.isTerminal();
	}
}

/** What a machine reads from its engine: the spec only in output position. */
interface Reads<M extends SomeSpec> {
	readonly state: () => State<M>;
	readonly generation: () => number;
	readonly isBusy: () => boolean;
	readonly isTerminal: () => boolean;
}

/** A machine and the writer that moves it. */
export interface MachineWithWriter<M extends SomeSpec> {
	/** The machine, to read */
	readonly machine: Machine<M>;
	/** Its writer, to send it events */
	readonly writer: Writer<M>;
}

/**
 * A machine in its initial state, and its writer: the counterpart of
 * `vowWithResolver`.
 *
 * @param options The initial snapshot, the table and the panic boundary
 * @returns The machine and its writer
 *
 * @example
 * ```ts
 * import { Enum, type Split, unionKinds } from "@sekhmet/enum/core/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { machineWithWriter, type Spec } from "@sekhmet/machine";
 * import { assert, assertEquals } from "@std/assert";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>>;
 *
 * const { machine: lamp, writer } = machineWithWriter<Lamp>({
 * 	initial: new Enum("Off"),
 * 	table: {
 * 		On: { toggle: () => Ok(new Enum("Off")) },
 * 		Off: { toggle: () => Ok(new Enum("On")) },
 * 	},
 * 	panics: definePanicRuntime(),
 * });
 *
 * // A synchronous handler settles the send at once
 * const sent = writer.send(new Enum("toggle")).value();
 * // a main Vow of a main Outcome of a main Result
 * assert(sent.unwrap().unwrap().isOk());
 * assertEquals(unionKinds(lamp.state()), "On");
 * ```
 */
export function machineWithWriter<M extends SomeSpec>(
	options: Omit<MachineOptions<M>, "withWriter">,
): MachineWithWriter<M> {
	// Assigned by the constructor, which always hands out the writer.
	let handed!: Writer<M>;
	const machine = new Machine<M>({
		...options,
		withWriter: (writer) => {
			handed = writer;
		},
	});

	return { machine, writer: handed };
}

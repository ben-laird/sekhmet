/**
 * {@linkcode Transition}: what a machine did when it took an event.
 *
 * @module
 */

import type { Event, SomeSpec, State } from "./spec.ts";

/**
 * A transition the machine made: the snapshot it left, the event that moved
 * it, and the snapshot it holds now, each snapshot with its generation. A
 * self-transition (a handler that returns the state it was given) is a
 * transition too, so it moves the generation as well: `toGeneration` is
 * always `fromGeneration + 1`.
 */
export interface Transition<M extends SomeSpec> {
	/** The snapshot the machine left */
	readonly from: State<M>;
	/** The event that moved it */
	readonly event: Event<M>;
	/** The snapshot the machine holds now */
	readonly to: State<M>;
	/** The machine's generation while it held `from` */
	readonly fromGeneration: number;
	/** The machine's generation now it holds `to`: one more */
	readonly toGeneration: number;
}

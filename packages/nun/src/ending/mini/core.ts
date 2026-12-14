/**
 * The `Ending` class, its `Done` and `Closed` constructors, and the
 * `Closer` a `Closed` names.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * Who severed a connection, carried by a `Closed` ending: the receiver
 * decides whether that is an error or a clean end.
 *
 * - `"sender"`: the sender closed;
 * - `"receiver"`: the receiver closed.
 *
 * A view always closes with its own closer, so `by` can't be forged by
 * ending a view's lifetime. A channel is never closed as a whole:
 * `channel()` hands out only its two views. To tear one down, close both,
 * or adopt both into one `Lifetime` and end that.
 */
export type Closer = "sender" | "receiver";

/**
 * What a `Closed` ending holds: who severed the connection.
 *
 * @example
 * ```ts
 * import type { Closing } from "@sekhmet/nun/ending/mini";
 *
 * const closing: Closing = { by: "sender" };
 * ```
 */
export interface Closing {
	/** Who severed the connection. */
	readonly by: Closer;
}

/**
 * The variant types for an Ending:
 * - `Done`: the producer finished, so no more values come;
 * - `Closed`: the connection was severed, by the closer it names.
 */
type Variants = Split<{
	Done: [];
	Closed: [closing: Closing];
}>;

export type { Variants as EndingVariants };

/**
 * How a stream ended when nothing failed: `Done` (the producer finished)
 * or `Closed({ by })` (a view severed the connection). A signal's end is an
 * `Outcome` of it: `Ok(Done())` and `Ok(Closed({ by }))` are clean ends,
 * and `Panicked(payload)` is a bug's. A `Closed` sits in `Ok` because the
 * receiver decides whether a severed connection is an error.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Closed, Done, type Ending } from "@sekhmet/nun/ending/mini";
 *
 * const describe = (ending: Ending): string => {
 * 	return match(ending)({
 * 		Done: () => "done",
 * 		Closed: ({ by }) => `closed by ${by}`,
 * 	});
 * };
 *
 * assertEquals(describe(Done()), "done");
 * assertEquals(describe(Closed({ by: "sender" })), "closed by sender");
 * ```
 */
export class Ending extends Enum<Variants> {}

/**
 * Constructs the ending of a producer that finished (the `Done` variant).
 *
 * @returns A `Done` ending
 *
 * @example
 * ```ts
 * import { Done, type Ending } from "@sekhmet/nun/ending/mini";
 *
 * const ending: Ending = Done();
 * ```
 */
export function Done(): Ending {
	return new Ending("Done");
}

/**
 * Constructs the ending of a severed connection (the `Closed` variant).
 *
 * @param closing Who severed it
 * @returns A `Closed` ending
 *
 * @example
 * ```ts
 * import { Closed, type Ending } from "@sekhmet/nun/ending/mini";
 *
 * const ending: Ending = Closed({ by: "receiver" });
 * ```
 */
export function Closed(closing: Closing): Ending {
	return new Ending("Closed", closing);
}

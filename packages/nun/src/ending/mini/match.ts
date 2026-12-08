/**
 * Matching an ending exhaustively: `match`.
 *
 * @module
 */

import { type MatchArms, match as matchEnum } from "@sekhmet/enum/core/mini";
import type { Ending, EndingVariants } from "./core.ts";

/**
 * Matches an ending exhaustively, one arm per variant: `@sekhmet/enum`'s
 * `match`, typed for `Ending`. The main `Ending`'s `.match(arms)` is its
 * method form.
 *
 * @param self The ending to match
 * @returns Takes the arms and returns what the ending's arm returns
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, match } from "@sekhmet/nun/ending/mini";
 *
 * const described = match(Closed({ by: "receiver" }))({
 * 	Done: () => "done",
 * 	Closed: ({ by }) => `closed by ${by}`,
 * });
 * assertEquals(described, "closed by receiver");
 * ```
 */
export function match(
	self: Ending,
): <U>(arms: MatchArms<EndingVariants, U>) => U {
	return matchEnum(self);
}

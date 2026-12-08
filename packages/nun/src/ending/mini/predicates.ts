/**
 * Testing an ending: `isDone`, `isClosed` and `isClosedAnd`.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Closing, Ending, EndingVariants } from "./core.ts";

/**
 * Checks whether the producer finished.
 *
 * @param self The ending to check
 * @returns Whether it is `Done`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, Done, isDone } from "@sekhmet/nun/ending/mini";
 *
 * assertEquals(isDone(Done()), true);
 * assertEquals(isDone(Closed({ by: "sender" })), false);
 * ```
 */
export function isDone(
	self: Ending,
): self is Enum<Isolate<EndingVariants, "Done">> & Ending {
	return isolate(self, "Done");
}

/**
 * Checks whether the connection was severed.
 *
 * Narrows the variant, so who closed it can be read directly.
 *
 * @param self The ending to check
 * @returns Whether it is `Closed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, Done, isClosed } from "@sekhmet/nun/ending/mini";
 *
 * assertEquals(isClosed(Closed({ by: "sender" })), true);
 * assertEquals(isClosed(Done()), false);
 * ```
 */
export function isClosed(
	self: Ending,
): self is Enum<Isolate<EndingVariants, "Closed">> & Ending {
	return isolate(self, "Closed");
}

/**
 * Checks whether the connection was severed, and who severed it satisfies
 * a predicate.
 *
 * @param self The ending to check
 * @param predicate Tests who closed it
 * @returns Whether it is `Closed` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, isClosedAnd } from "@sekhmet/nun/ending/mini";
 *
 * const ending = Closed({ by: "receiver" });
 * assertEquals(isClosedAnd(ending, ({ by }) => by === "receiver"), true);
 * assertEquals(isClosedAnd(ending, ({ by }) => by === "sender"), false);
 * ```
 */
export function isClosedAnd(
	self: Ending,
	predicate: (closing: Closing) => boolean,
): self is Enum<Isolate<EndingVariants, "Closed">> & Ending {
	return isolateAnd(self, "Closed", predicate);
}

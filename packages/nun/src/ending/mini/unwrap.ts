/**
 * Taking what an ending holds, or panicking: `expectClosed` and
 * `unwrapClosed`.
 *
 * @module
 */

import { assertIsolated, union } from "@sekhmet/enum/core/mini";
import type { Closing, Ending } from "./core.ts";

/**
 * Takes who severed the connection, or panics with `message`.
 *
 * @param self The ending
 * @param message The panic's message when it is not `Closed`
 * @returns Who closed it
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Done`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, expectClosed } from "@sekhmet/nun/ending/mini";
 *
 * assertEquals(expectClosed(Closed({ by: "sender" }), "a close"), { by: "sender" });
 * ```
 */
export function expectClosed(self: Ending, message: string): Closing {
	assertIsolated(self, "Closed", message);

	return union(self);
}

/**
 * Takes who severed the connection, or panics.
 *
 * @param self The ending
 * @returns Who closed it
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Done`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, unwrapClosed } from "@sekhmet/nun/ending/mini";
 *
 * assertEquals(unwrapClosed(Closed({ by: "receiver" })).by, "receiver");
 * ```
 */
export function unwrapClosed(self: Ending): Closing {
	return expectClosed(self, "Ending unwrapClosed failed!");
}

/**
 * Testing an acquisition: `isAcquired` and `isCancelled`.
 *
 * @module
 */

import { type Enum, type Isolate, isolate } from "@sekhmet/enum/core/mini";
import type { Acquisition, AcquisitionVariants } from "./core.ts";

/**
 * Checks whether a wait got a permit.
 *
 * Narrows the variant, so the permit can be read directly, and the reason
 * to `never`, so it fits an acquisition of any reason.
 *
 * @template C The cause the permit ends with
 * @template R The reason a cancelled wait carries
 * @param self The acquisition to check
 * @returns Whether it is `Acquired`
 *
 * @example
 * ```ts
 * import { Cancelled, isAcquired } from "@sekhmet/sync/acquisition/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isAcquired(Cancelled("timed out")), false);
 * ```
 */
export function isAcquired<C, R>(
	self: Acquisition<C, R>,
): self is Enum<Isolate<AcquisitionVariants<C, R>, "Acquired">> &
	Acquisition<C, never> {
	return isolate(self, "Acquired");
}

/**
 * Checks whether a wait was cancelled before it got a permit.
 *
 * Narrows the variant, so the reason can be read directly.
 *
 * @template C The cause a permit would end with
 * @template R The reason it carries
 * @param self The acquisition to check
 * @returns Whether it is `Cancelled`
 *
 * @example
 * ```ts
 * import { Cancelled, isCancelled } from "@sekhmet/sync/acquisition/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isCancelled(Cancelled("timed out")), true);
 * ```
 */
export function isCancelled<C, R>(
	self: Acquisition<C, R>,
): self is Enum<Isolate<AcquisitionVariants<C, R>, "Cancelled">> &
	Acquisition<C, R> {
	return isolate(self, "Cancelled");
}

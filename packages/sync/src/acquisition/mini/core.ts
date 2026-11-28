/**
 * The {@linkcode Acquisition} class and its `Acquired` and `Cancelled`
 * constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { Permit } from "../../permit.ts";

/**
 * The variants of an {@linkcode Acquisition}, for type-level work on them.
 *
 * @template C The cause the permit ends with
 * @template R The reason a cancelled wait carries
 */
type Variants<C, R> = Split<{
	/** The wait got a permit, held until it ends. */
	Acquired: [permit: Permit<C>];
	/** The wait's signal dispatched first: it left the queue with this reason. */
	Cancelled: [reason: R];
}>;

export type { Variants as AcquisitionVariants };

/**
 * How a semaphore wait settled: `Acquired(permit)` or `Cancelled(reason)`.
 * A wait never settles any other way, and never hangs once its signal
 * dispatches.
 *
 * It is invariant in `C`, since the permit it holds is a `Lifetime` that
 * ends with a `C`.
 *
 * @template C The cause the permit ends with
 * @template R The reason a cancelled wait carries (`never` when the wait
 *   had no signal)
 *
 * @example
 * ```ts
 * import { match } from "@sekhmet/enum/core/mini";
 * import { type Acquisition, Cancelled } from "@sekhmet/sync/acquisition/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const settled: Acquisition<string, string> = Cancelled("timed out");
 * const line = match(settled)({
 * 	Acquired: () => "got a permit",
 * 	Cancelled: (reason) => `gave up: ${reason}`,
 * });
 *
 * assertEquals(line, "gave up: timed out");
 * ```
 */
export class Acquisition<C, out R = never> extends Enum<Variants<C, R>> {}

/**
 * A wait that got a permit.
 *
 * @template C The cause the permit ends with
 * @template R The reason a cancelled wait would carry (defaults to never)
 * @param permit The permit, held until it ends
 * @returns The `Acquired` acquisition
 *
 * @example
 * ```ts
 * import { Lifetime } from "@sekhmet/lifetime";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Acquired, isAcquired } from "@sekhmet/sync/acquisition/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const permit = new Lifetime<undefined, string>({
 * 	value: undefined,
 * 	panics: definePanicRuntime(),
 * });
 * assertEquals(isAcquired(Acquired(permit)), true);
 * ```
 */
export function Acquired<C, R = never>(permit: Permit<C>): Acquisition<C, R> {
	return new Acquisition<C, R>("Acquired", permit);
}

/**
 * A wait whose signal dispatched before it got a permit.
 *
 * @template C The cause a permit would end with
 * @template R The reason it carries
 * @param reason The signal's value
 * @returns The `Cancelled` acquisition
 *
 * @example
 * ```ts
 * import { Cancelled, isCancelled } from "@sekhmet/sync/acquisition/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isCancelled(Cancelled("timed out")), true);
 * ```
 */
export function Cancelled<C = never, R = unknown>(
	reason: R,
): Acquisition<C, R> {
	return new Acquisition<C, R>("Cancelled", reason);
}

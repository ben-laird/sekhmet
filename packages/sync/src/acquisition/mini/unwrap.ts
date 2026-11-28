/**
 * Getting the permit out of an acquisition: `expectAcquired` and
 * `unwrapAcquired` panic on a cancelled wait.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { panic } from "@sekhmet/panic";
import type { Permit } from "../../permit.ts";
import type { Acquisition } from "./core.ts";

/**
 * Returns the permit of `Acquired`, or panics with `message` on
 * `Cancelled`, the acquisition as the panic's cause.
 *
 * @template C The cause the permit ends with
 * @template R The reason a cancelled wait carries
 * @param self The acquisition to unwrap
 * @param message Why it should have been acquired
 * @returns The permit
 * @throws `Panic` with `message` when it is `Cancelled`
 *
 * @example
 * ```ts
 * import { Cancelled, expectAcquired } from "@sekhmet/sync/acquisition/mini";
 * import { assertThrows } from "@std/assert";
 *
 * assertThrows(() => expectAcquired(Cancelled("timed out"), "no signal was given"));
 * ```
 */
export function expectAcquired<C, R>(
	self: Acquisition<C, R>,
	message: string,
): Permit<C> {
	return match(self)({
		Acquired: (permit) => permit,
		Cancelled: () => panic({ message, cause: self }),
	});
}

/**
 * Returns the permit of `Acquired`, or panics on `Cancelled`. Prefer
 * {@linkcode expectAcquired}, whose message says why it should be acquired.
 *
 * @template C The cause the permit ends with
 * @template R The reason a cancelled wait carries
 * @param self The acquisition to unwrap
 * @returns The permit
 * @throws `Panic` when it is `Cancelled`
 *
 * @example
 * ```ts
 * import { Cancelled, unwrapAcquired } from "@sekhmet/sync/acquisition/mini";
 * import { assertThrows } from "@std/assert";
 *
 * assertThrows(() => unwrapAcquired(Cancelled("timed out")));
 * ```
 */
export function unwrapAcquired<C, R>(self: Acquisition<C, R>): Permit<C> {
	return expectAcquired(self, "Acquisition unwrapAcquired failed!");
}

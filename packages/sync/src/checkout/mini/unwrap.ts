/**
 * Getting the guard out of a checkout: `expectCheckedOut` and
 * `unwrapCheckedOut`. A `Panicked` checkout is resumed (its payload is
 * thrown again, unchanged, so it isn't reported twice); the other variants
 * panic.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import type { Lifetime } from "@sekhmet/lifetime";
import { panic } from "@sekhmet/panic";
import type { Checkout } from "./core.ts";

/**
 * Returns the guard of `CheckedOut`. A `Panicked` checkout's payload is
 * thrown again, unchanged; `Cancelled` and `Refused` panic with `message`,
 * the checkout as the panic's cause.
 *
 * @template T The type of the pooled resource
 * @template C The cause the guard ends with
 * @template R The reason a cancelled checkout carries
 * @param self The checkout to unwrap
 * @param message Why it should have been checked out
 * @returns The guard
 * @throws The payload of `Panicked`, or a `Panic` with `message` for
 *   `Cancelled` and `Refused`
 *
 * @example
 * ```ts
 * import { expectCheckedOut, Panicked, Refused } from "@sekhmet/sync/checkout/mini";
 * import { assertThrows } from "@std/assert";
 *
 * assertThrows(() => expectCheckedOut(Refused("shutdown"), "the pool is open"));
 * assertThrows(
 * 	() => expectCheckedOut(Panicked(new RangeError("bad port")), "connects"),
 * 	RangeError,
 * 	"bad port",
 * );
 * ```
 */
export function expectCheckedOut<T, C, R>(
	self: Checkout<T, C, R>,
	message: string,
): Lifetime<T, C> {
	return match(self)({
		CheckedOut: (guard) => guard,
		Cancelled: () => panic({ message, cause: self }),
		Refused: () => panic({ message, cause: self }),
		Panicked: (payload) => {
			throw payload;
		},
	});
}

/**
 * Returns the guard of `CheckedOut`, as {@linkcode expectCheckedOut} does
 * with a default message. Prefer `expectCheckedOut`, whose message says
 * why it should be checked out.
 *
 * @template T The type of the pooled resource
 * @template C The cause the guard ends with
 * @template R The reason a cancelled checkout carries
 * @param self The checkout to unwrap
 * @returns The guard
 * @throws The payload of `Panicked`, or a `Panic` for `Cancelled` and
 *   `Refused`
 *
 * @example
 * ```ts
 * import { Cancelled, unwrapCheckedOut } from "@sekhmet/sync/checkout/mini";
 * import { assertThrows } from "@std/assert";
 *
 * assertThrows(() => unwrapCheckedOut(Cancelled("timed out")));
 * ```
 */
export function unwrapCheckedOut<T, C, R>(
	self: Checkout<T, C, R>,
): Lifetime<T, C> {
	return expectCheckedOut(self, "Checkout unwrapCheckedOut failed!");
}

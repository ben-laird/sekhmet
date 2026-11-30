/**
 * Reading a SetupEnd as an `Option`: `cause`, `panic`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Panic } from "@sekhmet/panic/mini";
import type { SetupEnd } from "./core.ts";

/**
 * The cause a resource's lifetime ended with: `Some` of it for `Ended`, else `None`.
 *
 * @param self The setup end to read
 * @returns `Some(cause)` for `Ended`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { cause, Ended, InitPanicked } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * assertEquals(unwrap(cause(Ended("done"))), "done");
 * assertEquals(isNone(cause(InitPanicked(FAILURE))), true);
 * ```
 */
export function cause<C>(self: SetupEnd<C>): Option<C> {
	return match(self)({
		Ended: (value) => Some(value),
		InitPanicked: () => None<C>(),
	});
}

/**
 * The panic `init` panicked with: `Some` of it for `InitPanicked`, else `None`.
 *
 * @param self The setup end to read
 * @returns `Some(panic)` for `InitPanicked`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ended, InitPanicked, panic } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * assertEquals(unwrap(panic(InitPanicked(FAILURE))).message, "handshake failed");
 * assertEquals(isNone(panic(Ended("done"))), true);
 * ```
 */
export function panic<C>(self: SetupEnd<C>): Option<Panic<unknown>> {
	return match(self)({
		Ended: () => None<Panic<unknown>>(),
		InitPanicked: (value) => Some(value),
	});
}

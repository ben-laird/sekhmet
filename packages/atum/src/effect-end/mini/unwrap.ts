/**
 * Taking what an effect's end holds, or panicking: `expectPanicked` and
 * `unwrapPanicked`. `Disposed` holds nothing, so it has no unwrap.
 *
 * @module
 */

import { assertIsolated, union } from "@sekhmet/enum/core/mini";
import type { EffectEnd } from "./core.ts";

/**
 * Takes the payload of an effect whose body panicked, or panics with
 * `message`.
 *
 * @param self The end
 * @param message The panic's message when it is not `Panicked`
 * @returns The payload
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Disposed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectPanicked, Panicked } from "@sekhmet/atum/effect-end/mini";
 *
 * assertEquals(expectPanicked(Panicked("boom"), "a panicked effect"), "boom");
 * ```
 */
export function expectPanicked(self: EffectEnd, message: string): unknown {
	assertIsolated(self, "Panicked", message);
	return union(self);
}

/**
 * Takes the payload of an effect whose body panicked, or panics.
 *
 * @param self The end
 * @returns The payload
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Disposed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panicked, unwrapPanicked } from "@sekhmet/atum/effect-end/mini";
 *
 * assertEquals(unwrapPanicked(Panicked("boom")), "boom");
 * ```
 */
export function unwrapPanicked(self: EffectEnd): unknown {
	return expectPanicked(self, "EffectEnd unwrapPanicked failed!");
}

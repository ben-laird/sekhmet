/**
 * The `EffectEnd` class and its `Disposed` and `Panicked` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * The variant types for an EffectEnd:
 * - `Disposed`: its lifetime ended, by its owner or by you;
 * - `Panicked`: its body panicked, with the payload the boundary caught.
 */
type Variants = Split<{
	Disposed: [];
	Panicked: [payload: unknown];
}>;

export type { Variants as EffectEndVariants };

/**
 * How an effect ended: what its `ended` signal dispatches, once.
 *
 * - `Disposed()`: its lifetime ended, because its owner ended (a `root`,
 *   or the run of an effect it was made in) or you ended it.
 * - `Panicked(payload)`: its body panicked. The realm's panic boundary
 *   caught and reported the panic, the effect stopped, and its siblings
 *   kept running. The payload is always a `Panic`, typed `unknown`.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Disposed, type EffectEnd, Panicked } from "@sekhmet/atum/effect-end/mini";
 *
 * const describe = (end: EffectEnd): string => {
 * 	return match(end)({
 * 		Disposed: () => "disposed",
 * 		Panicked: () => "panicked",
 * 	});
 * };
 *
 * assertEquals(describe(Disposed()), "disposed");
 * assertEquals(describe(Panicked(new Error("boom"))), "panicked");
 * ```
 */
export class EffectEnd extends Enum<Variants> {}

/**
 * Constructs the end of an effect whose lifetime ended (the `Disposed`
 * variant).
 *
 * @returns A `Disposed` end
 *
 * @example
 * ```ts
 * import { Disposed, type EffectEnd } from "@sekhmet/atum/effect-end/mini";
 *
 * const end: EffectEnd = Disposed();
 * ```
 */
export function Disposed(): EffectEnd {
	return new EffectEnd("Disposed");
}

/**
 * Constructs the end of an effect whose body panicked (the `Panicked`
 * variant).
 *
 * @param payload What the panic boundary caught: a `Panic`, typed `unknown`
 * @returns A `Panicked` end
 *
 * @example
 * ```ts
 * import { type EffectEnd, Panicked } from "@sekhmet/atum/effect-end/mini";
 *
 * const end: EffectEnd = Panicked(new Error("boom"));
 * ```
 */
export function Panicked(payload: unknown): EffectEnd {
	return new EffectEnd("Panicked", payload);
}

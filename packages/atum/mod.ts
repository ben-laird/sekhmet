/**
 * `@sekhmet/atum`: fine-grained reactivity, SolidJS-style, built from a
 * graph of `@sekhmet/nun` nodes. A prototype being built in phases (#342);
 * so far it holds `EffectEnd`, how an effect ends. Import its `Disposed`
 * and `Panicked` constructors from `@sekhmet/atum/effect-end`.
 *
 * @example
 * ```ts
 * import { EffectEnd } from "@sekhmet/atum";
 * import { Disposed } from "@sekhmet/atum/effect-end";
 * import { assertEquals } from "@std/assert";
 *
 * const end: EffectEnd = Disposed();
 * assertEquals(end.isDisposed(), true);
 * ```
 *
 * @module
 */

export {
	EffectEnd,
	type EffectEndVariants,
} from "./src/effect-end/main/mod.ts";

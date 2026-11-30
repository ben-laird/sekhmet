/**
 * Testing an adoption: `isAdopted`, `isAlreadyOwned`, `isWouldCycle`, `isChildEnded` and `isParentEnded`.
 *
 * @module
 */

import { type Enum, type Isolate, isolate } from "@sekhmet/enum/core/mini";
import type { Adoption, AdoptionVariants } from "./core.ts";

/**
 * Checks whether an adoption is `Adopted`: the child now belongs to the parent.
 *
 * @param self The adoption to check
 * @returns Whether it is `Adopted`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Adopted, AlreadyOwned, isAdopted } from "@sekhmet/lifetime/adoption/mini";
 *
 * assertEquals(isAdopted(Adopted()), true);
 * assertEquals(isAdopted(AlreadyOwned()), false);
 * ```
 */
export function isAdopted(
	self: Adoption,
): self is Enum<Isolate<AdoptionVariants, "Adopted">> & Adoption {
	return isolate(self, "Adopted");
}

/**
 * Checks whether an adoption is `AlreadyOwned`: the child already had an owner.
 *
 * @param self The adoption to check
 * @returns Whether it is `AlreadyOwned`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { AlreadyOwned, isAlreadyOwned, WouldCycle } from "@sekhmet/lifetime/adoption/mini";
 *
 * assertEquals(isAlreadyOwned(AlreadyOwned()), true);
 * assertEquals(isAlreadyOwned(WouldCycle()), false);
 * ```
 */
export function isAlreadyOwned(
	self: Adoption,
): self is Enum<Isolate<AdoptionVariants, "AlreadyOwned">> & Adoption {
	return isolate(self, "AlreadyOwned");
}

/**
 * Checks whether an adoption is `WouldCycle`: the child is the parent or one of its owners.
 *
 * @param self The adoption to check
 * @returns Whether it is `WouldCycle`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { ChildEnded, isWouldCycle, WouldCycle } from "@sekhmet/lifetime/adoption/mini";
 *
 * assertEquals(isWouldCycle(WouldCycle()), true);
 * assertEquals(isWouldCycle(ChildEnded()), false);
 * ```
 */
export function isWouldCycle(
	self: Adoption,
): self is Enum<Isolate<AdoptionVariants, "WouldCycle">> & Adoption {
	return isolate(self, "WouldCycle");
}

/**
 * Checks whether an adoption is `ChildEnded`: the child had already started ending.
 *
 * @param self The adoption to check
 * @returns Whether it is `ChildEnded`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { ChildEnded, isChildEnded, ParentEnded } from "@sekhmet/lifetime/adoption/mini";
 *
 * assertEquals(isChildEnded(ChildEnded()), true);
 * assertEquals(isChildEnded(ParentEnded()), false);
 * ```
 */
export function isChildEnded(
	self: Adoption,
): self is Enum<Isolate<AdoptionVariants, "ChildEnded">> & Adoption {
	return isolate(self, "ChildEnded");
}

/**
 * Checks whether an adoption is `ParentEnded`: the parent was ending, so the child was ended at once.
 *
 * @param self The adoption to check
 * @returns Whether it is `ParentEnded`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Adopted, isParentEnded, ParentEnded } from "@sekhmet/lifetime/adoption/mini";
 *
 * assertEquals(isParentEnded(ParentEnded()), true);
 * assertEquals(isParentEnded(Adopted()), false);
 * ```
 */
export function isParentEnded(
	self: Adoption,
): self is Enum<Isolate<AdoptionVariants, "ParentEnded">> & Adoption {
	return isolate(self, "ParentEnded");
}

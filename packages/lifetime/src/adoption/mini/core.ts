/**
 * What adopting a child did, as a mini enum: the {@linkcode Adoption} class
 * and its `Adopted`, `AlreadyOwned`, `WouldCycle`, `ChildEnded` and
 * `ParentEnded` constructors. Lifetime hands out the main `Adoption`,
 * generated from this one.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/** The variants of {@linkcode Adoption}. */
type Variants = Split<{
	/** The child now belongs to this lifetime. */
	Adopted: [];
	/** The child already has an owner; a lifetime has at most one. */
	AlreadyOwned: [];
	/** The child is this lifetime or one of its owners. */
	WouldCycle: [];
	/** The child had already started ending: there is nothing to own. */
	ChildEnded: [];
	/**
	 * This lifetime is ending or has ended, so the child was ended at once
	 * (or, if `fromParent` panicked, left an Alive root).
	 */
	ParentEnded: [];
}>;

export type { Variants as AdoptionVariants };

/**
 * What `adopt` did. Only `Adopted` makes the child part of the parent's
 * teardown; every other variant says why not, and none leaks the child:
 * `ParentEnded` ended it at once. Read it with its predicates or `match`.
 * No variant holds a value, so it has no accessors or unwraps.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Lifetime } from "@sekhmet/lifetime";
 * import {
 * 	isAdopted,
 * 	isAlreadyOwned,
 * 	isWouldCycle,
 * } from "@sekhmet/lifetime/adoption/mini";
 * import { assert } from "@std/assert";
 *
 * const panics = definePanicRuntime();
 * const parent = new Lifetime<string, string>({ value: "parent", panics });
 * const child = new Lifetime<string, string>({ value: "child", panics });
 *
 * assert(isAdopted(parent.adopt({ child })));
 * assert(isAlreadyOwned(parent.adopt({ child })));
 * assert(isWouldCycle(child.adopt({ child: parent })));
 * ```
 */
export class Adoption extends Enum<Variants> {}

/**
 * The child now belongs to the parent: it ends in the parent's teardown.
 *
 * @returns The `Adopted` adoption
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Adopted, isAdopted } from "@sekhmet/lifetime/adoption/mini";
 *
 * assertEquals(isAdopted(Adopted()), true);
 * ```
 */
export function Adopted(): Adoption {
	return new Adoption("Adopted");
}

/**
 * The child already had an owner, so it wasn't adopted again.
 *
 * @returns The `AlreadyOwned` adoption
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { AlreadyOwned, isAlreadyOwned } from "@sekhmet/lifetime/adoption/mini";
 *
 * assertEquals(isAlreadyOwned(AlreadyOwned()), true);
 * ```
 */
export function AlreadyOwned(): Adoption {
	return new Adoption("AlreadyOwned");
}

/**
 * The child is the parent or one of its owners, so adopting it would make a
 * cycle.
 *
 * @returns The `WouldCycle` adoption
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isWouldCycle, WouldCycle } from "@sekhmet/lifetime/adoption/mini";
 *
 * assertEquals(isWouldCycle(WouldCycle()), true);
 * ```
 */
export function WouldCycle(): Adoption {
	return new Adoption("WouldCycle");
}

/**
 * The child had already started ending, so there was nothing to own.
 *
 * @returns The `ChildEnded` adoption
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { ChildEnded, isChildEnded } from "@sekhmet/lifetime/adoption/mini";
 *
 * assertEquals(isChildEnded(ChildEnded()), true);
 * ```
 */
export function ChildEnded(): Adoption {
	return new Adoption("ChildEnded");
}

/**
 * The parent is ending or has ended, so the child was ended at once.
 *
 * @returns The `ParentEnded` adoption
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isParentEnded, ParentEnded } from "@sekhmet/lifetime/adoption/mini";
 *
 * assertEquals(isParentEnded(ParentEnded()), true);
 * ```
 */
export function ParentEnded(): Adoption {
	return new Adoption("ParentEnded");
}

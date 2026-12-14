/**
 * The cycle check of adoption, private to the package: whether a child would
 * become one of its own owners.
 *
 * @module
 */

/**
 * One link of an owner chain, as the cycle check walks it: the owning
 * lifetime, and the link to its own owner.
 *
 * @internal
 */
export interface OwnerChain {
	/** The owning lifetime */
	readonly owner: object;
	/** The owner's own link, `undefined` at a root */
	readonly up: () => OwnerChain | undefined;
}

/**
 * Whether adopting `child` into `parent` would make a cycle: `child` is
 * `parent` itself, or one of its owners at any depth.
 *
 * Only a lifetime that has adopted can own anything, so the owner chain is
 * walked only for a child that has: a new child, the common case, costs the
 * same at any depth (#366).
 *
 * @internal
 */
export function wouldCycle({
	parent,
	owners,
	child,
	childHasAdopted,
}: {
	/** The lifetime adopting */
	readonly parent: object;
	/** The parent's own owner link, `undefined` when it is a root */
	readonly owners: OwnerChain | undefined;
	/** The lifetime being adopted */
	readonly child: object;
	/** Whether `child` has ever adopted a lifetime */
	readonly childHasAdopted: boolean;
}): boolean {
	if (child === parent) {
		return true;
	}
	if (!childHasAdopted) {
		return false;
	}
	for (let link = owners; link !== undefined; link = link.up()) {
		if (link.owner === child) {
			return true;
		}
	}
	return false;
}

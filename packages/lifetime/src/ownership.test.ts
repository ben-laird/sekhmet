/**
 * The cycle check of adoption: a child is refused when it is the parent or
 * one of its owners, and a child that has never adopted is let in without
 * walking the owner chain, so making a child costs the same at any depth
 * (#366).
 */

import { assert, assertEquals } from "@std/assert";
import { type OwnerChain, wouldCycle } from "./ownership.ts";

/** A parent directly under a root. */
const SHALLOW = 1;

/** A parent deep in the tree, where #366's walk cost 18 times as much. */
const DEEP = 800;

/**
 * An owner chain `depth` links long, counting each step the walk takes up
 * it: `owners` is the parent's own link, and `top` the root at its end.
 */
function ownerChain({ depth }: { readonly depth: number }): {
	readonly owners: OwnerChain | undefined;
	readonly top: object;
	readonly visits: () => number;
} {
	let visited = 0;
	const top = {};
	let owners: OwnerChain | undefined;
	for (let level = 0; level < depth; level++) {
		const up = owners;
		owners = {
			owner: level === 0 ? top : {},
			up: () => {
				visited++;
				return up;
			},
		};
	}
	return { owners, top, visits: () => visited };
}

Deno.test("a new child is let in without walking the owner chain, at any depth", () => {
	// Given: a parent directly under a root, and one deep in the tree
	const shallow = ownerChain({ depth: SHALLOW });
	const deep = ownerChain({ depth: DEEP });

	// When: each adopts a child that has never adopted
	const shallowCycle = wouldCycle({
		parent: {},
		owners: shallow.owners,
		child: {},
		childHasAdopted: false,
	});
	const deepCycle = wouldCycle({
		parent: {},
		owners: deep.owners,
		child: {},
		childHasAdopted: false,
	});

	// Then: neither is a cycle, and neither steps up the chain
	assert(!shallowCycle && !deepCycle, "a new child should never be a cycle");

	assertEquals(
		deep.visits(),
		shallow.visits(),
		"adopting a new child should do the same work at any depth",
	);

	assertEquals(
		deep.visits(),
		0,
		"adopting a new child should take no step up the chain",
	);
});

Deno.test("a child that has adopted is refused when it owns the parent, however deep", () => {
	// Given: a parent deep in the tree, whose root has adopted
	const { owners, top, visits } = ownerChain({ depth: DEEP });

	// When: the parent adopts its root, and then an unrelated lifetime
	const root = wouldCycle({
		parent: {},
		owners,
		child: top,
		childHasAdopted: true,
	});
	const stepsToRoot = visits();
	const unrelated = wouldCycle({
		parent: {},
		owners,
		child: {},
		childHasAdopted: true,
	});

	// Then: only its root is a cycle
	assert(root, "adopting an owner at the top of the chain should be a cycle");

	assertEquals(
		stepsToRoot,
		DEEP - 1,
		"finding the root should walk up the whole chain",
	);

	assert(!unrelated, "adopting a lifetime outside the chain should be allowed");
});

Deno.test("a lifetime adopting itself is a cycle, even before it has adopted", () => {
	// Given: a root parent
	const parent = {};

	// When: it adopts itself
	const cycle = wouldCycle({
		parent,
		owners: undefined,
		child: parent,
		childHasAdopted: false,
	});

	// Then: it is refused
	assert(cycle, "adopting oneself should be a cycle");
});

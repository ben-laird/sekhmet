/**
 * Internal: how a node's place becomes its one {@linkcode GraphNode}
 * handle. The package never exports this module; mini's `graphNode` and
 * main's `meta.node()` reach handles through it.
 *
 * @module
 */

import type { Place } from "@/src/kernel/nun.ts";
import { Operator, Subscriber } from "@/src/listener/main/mod.ts";
import type { GraphNode } from "./graph.ts";

/**
 * The node's one handle, built the first time it is asked for.
 *
 * @param place The node's place
 * @returns Its handle
 */
export function nodeOf(place: Place): GraphNode {
	return place.handle(build);
}

/** A frozen handle of closures over the place: plain data and handles out. */
function build(place: Place): GraphNode {
	return Object.freeze({
		label: place.label,
		sources: () => place.sources().map(nodeOf),
		listeners: () => {
			return place.listeners().map((into) => {
				if (into === undefined) {
					return Subscriber();
				}
				return Operator({ node: nodeOf(into) });
			});
		},
		ended: () => place.ended(),
	});
}

/**
 * Internal: how a node's place becomes its one mini {@linkcode GraphNode}
 * handle. The package never exports this module; mini's `graphNode`
 * reaches handles through it.
 *
 * @module
 */

import type { Place } from "@/src/kernel/nun.ts";
import { Operator, Subscriber } from "@/src/listener/mini/core.ts";
import type { GraphNode } from "./graph.ts";

/**
 * The node's one mini handle, built the first time it is asked for.
 *
 * @param place The node's place
 * @returns Its mini handle
 */
export function miniNodeOf(place: Place): GraphNode {
	return place.miniHandle(() => {
		return Object.freeze({
			label: place.label,
			sources: () => place.sources().map(miniNodeOf),
			listeners: () => {
				return place.listeners().map((into) => {
					if (into === undefined) return Subscriber<GraphNode>();
					return Operator({ node: miniNodeOf(into) });
				});
			},
			ended: () => place.ended(),
		});
	});
}

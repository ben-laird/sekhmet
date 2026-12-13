/**
 * Internal: how a node's place becomes its one main {@linkcode GraphNode}
 * handle. The package never exports this module; main's `meta.node()`
 * reaches handles through it.
 *
 * @module
 */

import type { Place } from "@/src/kernel/nun.ts";
import { Operator, Subscriber } from "@/src/listener/main/mod.ts";
import type { GraphNode } from "./mod.ts";

/**
 * The node's one main handle, built the first time it is asked for.
 *
 * @param place The node's place
 * @returns Its main handle
 */
export function mainNodeOf(place: Place): GraphNode {
	return place.mainHandle(() => {
		return Object.freeze({
			label: place.label,
			sources: () => place.sources().map(mainNodeOf),
			listeners: () => {
				return place.listeners().map((into) => {
					if (into === undefined) return Subscriber<GraphNode>();
					return Operator({ node: mainNodeOf(into) });
				});
			},
			ended: () => place.ended(),
		});
	});
}

/**
 * The graph a trace describes: `graph(events)` folds a trace's topology
 * records into plain nodes and links.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { graph } from "@sekhmet/thoth/graph";
 *
 * assertEquals(graph([]), { nodes: [], links: [] });
 * ```
 *
 * @module
 */

export {
	graph,
	type TraceGraph,
	type TraceLink,
	type TraceNode,
} from "./graph.ts";

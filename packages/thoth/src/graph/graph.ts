/**
 * `graph(events)`: the event graph a trace describes, folded from its
 * topology records into plain data.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import type { SubjectId } from "@sekhmet/nun/trace";
import { NunRecord } from "@sekhmet/nun/trace-record";
import type { TraceEvent } from "@/src/recorder/recorder.ts";

/**
 * A node of a traced graph: its subject id, its label, if it has one, and
 * whether it has finished (ended, with nothing left attached).
 *
 * @example
 * ```ts
 * import type { TraceNode } from "@sekhmet/thoth";
 *
 * const node: TraceNode = { id: 1, label: "numbers", finished: false };
 * ```
 */
export interface TraceNode {
	/** The node's subject id, from its `Opened` record. */
	readonly id: SubjectId;
	/** What the node is called, if it was given a name. */
	readonly label?: string;
	/** Whether the node has finished. */
	readonly finished: boolean;
}

/**
 * A link of a traced graph: from the node read to the node reading it, one
 * per link, as nun's snapshot spells them.
 *
 * @example
 * ```ts
 * import type { TraceLink } from "@sekhmet/thoth";
 *
 * const link: TraceLink = { from: 1, to: 2 };
 * ```
 */
export interface TraceLink {
	/** The node read. */
	readonly from: SubjectId;
	/** The node reading it. */
	readonly to: SubjectId;
}

/**
 * The event graph a trace describes, as plain data: every node it opened,
 * in the order they opened, and the links live at its end, in the order
 * they were made.
 *
 * @example
 * ```ts
 * import type { TraceGraph } from "@sekhmet/thoth";
 *
 * const empty: TraceGraph = { nodes: [], links: [] };
 * ```
 */
export interface TraceGraph {
	/** Every node opened, in the order they opened. */
	readonly nodes: readonly TraceNode[];
	/** The links live at the trace's end, in the order they were made. */
	readonly links: readonly TraceLink[];
}

/**
 * Folds a trace's topology records (`Opened`, `Linked`, `Unlinked` and
 * `Finished`) into the graph they describe at the trace's end: its nodes
 * and its live links. Pure: it reads only `events`, so pass a slice
 * (`trace.events().filter(…)`) to see the graph as it was at any point.
 * It holds no handle, so it serializes.
 *
 * A link made twice (two operators of one node reading the same source)
 * is listed twice, and an `Unlinked` takes away one of them.
 *
 * @param events The trace, in order
 * @returns The graph it describes
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { graph, tracing } from "@sekhmet/thoth";
 *
 * const panics = definePanicRuntime();
 * const { tracer, trace } = tracing({ panics });
 * const { receiver } = channel<number>({ panics, tracer, label: "numbers" });
 * receiver.map((n) => n * 2);
 *
 * assertEquals(graph(trace.events()), {
 * 	nodes: [
 * 		{ id: 1, label: "numbers", finished: false },
 * 		{ id: 2, label: "map", finished: false },
 * 	],
 * 	links: [{ from: 1, to: 2 }],
 * });
 * ```
 */
export function graph(events: readonly TraceEvent[]): TraceGraph {
	const nodes: TraceNode[] = [];
	const links: TraceLink[] = [];
	for (const { record } of events) {
		if (!(record instanceof NunRecord)) continue;
		match(record)({
			Opened: ({ subject, label }) => {
				if (label === undefined) {
					nodes.push({ id: subject, finished: false });
				} else {
					nodes.push({ id: subject, label, finished: false });
				}
			},
			Linked: ({ from, to }) => void links.push({ from, to }),
			Unlinked: ({ from, to }) => {
				const at = links.findIndex((link) => {
					return link.from === from && link.to === to;
				});
				if (at >= 0) links.splice(at, 1);
			},
			Finished: ({ node }) => {
				const at = nodes.findIndex((each) => each.id === node);
				const found = nodes[at];
				if (found !== undefined) nodes[at] = { ...found, finished: true };
			},
			Sent: () => undefined,
			Delivery: () => undefined,
		});
	}
	return { nodes, links };
}

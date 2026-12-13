/**
 * nun's event graph, read-only, in mini form: a {@linkcode GraphNode}
 * handle per node, a representation of it, never a way in, listing mini
 * `Listener`s, and {@linkcode snapshot}, the graph around some nodes as
 * plain data.
 *
 * @module
 */

import { isSome, unwrap } from "@sekhmet/enum/option/mini";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { describeThrown } from "@sekhmet/panic/mini/describe";
import { operator } from "@/src/listener/mini/accessors.ts";
import type { Listener } from "@/src/listener/mini/core.ts";
import { isSubscriber } from "@/src/listener/mini/predicates.ts";

/**
 * A node of nun's event graph, read-only, in mini form: what it reads
 * (`sources()`), what reads it (`listeners()`, mini `Listener`s) and
 * whether it has ended, each read as it is now. Get one with mini's
 * `graphNode(view)`; main's `view.meta.node()` hands out main's
 * `GraphNode`, which is one of these too.
 *
 * - **A representation, never a way in.** A handle is a frozen plain
 *   object whose members are closures returning plain data or other
 *   handles. Nothing reachable from it, by any route, reflection
 *   included, is a node, a receiver, a sender, a subscription, an
 *   operator's sink or an observer: seeing a private upstream channel
 *   grants no way to subscribe to it, send to it or close it.
 * - **One per node and form.** `graphNode` on every view of a node (a
 *   receiver, a channel's sender, an operator's sink, main views
 *   included) hands out the same mini handle, so handles compare by
 *   identity; main's `meta.node()` hands out the node's one main handle.
 *   What a handle reaches through `sources()` and `listeners()` is of its
 *   own form.
 * - **Free until asked.** A node builds each form's handle the first time
 *   one is asked for; reading the graph allocates only the arrays it
 *   returns.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { close, channel, graphNode, map } from "@sekhmet/nun/receiver/mini";
 * import { isOperator } from "@sekhmet/nun/listener/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const doubled = map(receiver, (n) => n * 2);
 * const source = graphNode(receiver);
 *
 * assertEquals(graphNode(doubled).sources(), [source]);
 * assertEquals(source.listeners().map(isOperator), [true]);
 * close(doubled);
 * assertEquals(source.listeners(), []);
 * ```
 */
export interface GraphNode {
	/**
	 * What the node is called: a built-in operator's name (`"map"`,
	 * `"merge"`, `"switchLatest"`, …), the `label` given to `channel` or
	 * `operator`, or `undefined` for one nobody named.
	 */
	readonly label: string | undefined;
	/**
	 * The nodes it reads, one per link, in the order they attached: an
	 * operator's source, and the arms and inners nun's own combinators
	 * follow. Empty for a channel.
	 */
	readonly sources: () => readonly GraphNode[];
	/**
	 * What reads it now, one per observer attached, in the order they
	 * attached: `Operator({ node })` for an operator feeding `node`,
	 * `Subscriber()` for a subscription. As many as its audience's
	 * `observers()`.
	 */
	readonly listeners: () => readonly Listener<GraphNode>[];
	/** Whether its stream has ended, so it refuses every later signal. */
	readonly ended: () => boolean;
}

/**
 * Which way {@linkcode snapshot} walks from its starting nodes: `"down"`
 * to what reads them, `"up"` to what they read, `"both"` either way.
 */
export type Direction = "down" | "up" | "both";

/** What {@linkcode snapshot} walks: where from, which way, and how far. */
export interface SnapshotOptions {
	/**
	 * The nodes it starts from, numbered first, in this order: handles of
	 * either form, since a main handle is a mini one too. The walk stays in
	 * each start's form, and nodes are told apart by their handles, so
	 * give it handles of one form: a node's mini and main handles would be
	 * numbered twice.
	 */
	readonly from: readonly GraphNode[];
	/** Which way it walks. */
	readonly direction: Direction;
	/**
	 * How many links from a starting node it walks at most, a whole number
	 * of at least 0 (`0` takes only the starting nodes); unbounded by
	 * default.
	 */
	readonly depth?: number | undefined;
}

/** One node of a {@linkcode GraphSnapshot}, as plain data. */
export interface SnapshotNode {
	/** Its number: dense, from 0, in the order the walk reached it. */
	readonly id: number;
	/** Its label, or `undefined` for one nobody named. */
	readonly label: string | undefined;
	/** Whether its stream had ended. */
	readonly ended: boolean;
	/** How many observers were attached: its listeners, of either kind. */
	readonly observers: number;
	/** How many of those were plain subscriptions (`Subscriber()`). */
	readonly subscribers: number;
}

/** One link of a {@linkcode GraphSnapshot}: `from` is read by `to`. */
export interface SnapshotLink {
	/** The id of the node read: the source. */
	readonly from: number;
	/** The id of the operator's node that reads it. */
	readonly to: number;
}

/**
 * The part of the event graph a {@linkcode snapshot} walked, as plain
 * data: serializable, comparable with `assertEquals`, and holding nothing
 * but numbers, strings and booleans.
 */
export interface GraphSnapshot {
	/** The nodes walked, in id order. */
	readonly nodes: readonly SnapshotNode[];
	/**
	 * The links between nodes walked, ordered by the reading-from node's id,
	 * then by the order its listeners attached; one per link, so an
	 * operator that reads a node twice shows twice.
	 */
	readonly links: readonly SnapshotLink[];
}

/** The facts of a `nun/InvalidSnapshotDepth` issue: the depth given. */
interface InvalidSnapshotDepthInfo {
	readonly depth: number;
}

/**
 * The event graph around some nodes, as plain data: a breadth-first walk
 * from `from`, `"down"` through listeners, `"up"` through sources, or
 * `"both"`, at most `depth` links out. Nodes are numbered densely in the
 * order the walk reaches them, so the same graph gives the same snapshot,
 * with no counter kept anywhere; links are the ones between nodes walked.
 *
 * It reads the graph as it is now, once: a snapshot never changes, and it
 * holds no handle, so it is safe to serialize or send to a devtools panel.
 * It costs time in what it walks and nothing else.
 *
 * @param options Where it starts, which way it walks, and how far
 * @returns The nodes and links walked
 * @throws {Panic} `nun/InvalidSnapshotDepth` when `depth` is not a whole
 *   number of at least 0
 *
 * @example A devtools walk
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { snapshot } from "@sekhmet/nun/graph/mini";
 * import {
 * 	channel,
 * 	filter,
 * 	graphNode,
 * 	map,
 * 	merge,
 * 	subscribe,
 * } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({
 * 	panics: definePanicRuntime(),
 * 	label: "clicks",
 * });
 * const doubled = map(receiver, (n) => n * 2);
 * subscribe(merge(doubled, [filter(receiver, (n) => n > 0)]), () => {});
 *
 * const { nodes, links } = snapshot({
 * 	from: [graphNode(receiver)],
 * 	direction: "down",
 * });
 * const lines = links.map(({ from, to }) => {
 * 	return `${nodes[from]?.label} -> ${nodes[to]?.label}`;
 * });
 * assertEquals(lines, [
 * 	"clicks -> map",
 * 	"clicks -> filter",
 * 	"map -> merge",
 * 	"filter -> merge",
 * ]);
 * assertEquals(nodes.map(({ subscribers }) => subscribers), [0, 0, 0, 1]);
 * ```
 */
export function snapshot({
	from,
	direction,
	depth,
}: SnapshotOptions): GraphSnapshot {
	checkDepth(depth);
	const ids = new Map<GraphNode, number>();
	const queue: { readonly node: GraphNode; readonly hops: number }[] = [];
	const reach = (node: GraphNode, hops: number): void => {
		if (ids.has(node)) return;
		ids.set(node, ids.size);
		queue.push({ node, hops });
	};
	for (const node of from) reach(node, 0);
	for (const { node, hops } of queue) {
		if (depth !== undefined && hops >= depth) continue;
		for (const next of neighbors({ node, direction })) reach(next, hops + 1);
	}
	const walked = [...ids.keys()];
	return {
		nodes: walked.map((node, id) => {
			const listeners = node.listeners();
			return {
				id,
				label: node.label,
				ended: node.ended(),
				observers: listeners.length,
				subscribers: listeners.filter(isSubscriber).length,
			};
		}),
		links: walked.flatMap((node, id) => {
			return readersOf(node).flatMap((reader) => {
				const to = ids.get(reader);
				return to === undefined ? [] : [{ from: id, to }];
			});
		}),
	};
}

/** Panics with `nun/InvalidSnapshotDepth` unless `depth` is absent or a whole number of at least 0. */
function checkDepth(depth: number | undefined): void {
	if (depth === undefined || (Number.isInteger(depth) && depth >= 0)) {
		return;
	}
	raiseToPanic(
		issue<InvalidSnapshotDepthInfo>({
			value: { depth },
			code: "nun/InvalidSnapshotDepth",
			message: "A snapshot's depth must be a whole number of at least 0.",
		}),
		{ message: `snapshot got a depth of ${describeThrown(depth)}` },
	);
}

/** The nodes of the operators reading `node`, one per link. */
function readersOf(node: GraphNode): readonly GraphNode[] {
	return node.listeners().flatMap((listener) => {
		const reading = operator(listener);
		return isSome(reading) ? [unwrap(reading).node] : [];
	});
}

/** The nodes one link from `node` the walk goes on to. */
function neighbors({
	node,
	direction,
}: {
	readonly node: GraphNode;
	readonly direction: Direction;
}): readonly GraphNode[] {
	switch (direction) {
		case "down":
			return readersOf(node);
		case "up":
			return node.sources();
		case "both":
			return [...readersOf(node), ...node.sources()];
	}
}

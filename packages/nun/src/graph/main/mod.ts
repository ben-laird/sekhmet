/**
 * nun's event graph, read-only: the {@linkcode GraphNode} handle main's
 * `view.meta.node()` hands out, a representation of its node, never a way
 * in; the main `Listener` its `listeners()` lists; and `snapshot`, the
 * graph around some nodes as plain data. Mini's `graphNode(view)` hands
 * out the mini handle instead (`@sekhmet/nun/graph/mini`).
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * receiver.subscribe(() => {});
 * assertEquals(receiver.meta.node().listeners()[0]?.isSubscriber(), true);
 * ```
 *
 * @module
 */

import type { Listener } from "../../listener/main/mod.ts";

export * from "../../listener/main/mod.ts";
export {
	type Direction,
	type GraphSnapshot,
	type SnapshotLink,
	type SnapshotNode,
	type SnapshotOptions,
	snapshot,
} from "../mini/graph.ts";

/**
 * A node of nun's event graph, read-only, in main form: what it reads
 * (`sources()`, main handles), what reads it (`listeners()`, main
 * `Listener`s, each `Operator` carrying a main handle) and whether it has
 * ended, each read as it is now. Get one with main's `view.meta.node()`.
 * It is a mini `GraphNode` too, so mini functions and `snapshot` read it.
 *
 * - **A representation, never a way in.** A handle is a frozen plain
 *   object whose members are closures returning plain data or other
 *   handles. Nothing reachable from it, by any route, reflection
 *   included, is a node, a receiver, a sender, a subscription, an
 *   operator's sink or an observer.
 * - **One per node.** Every main view of a node (a receiver, its
 *   `Receiver.fromMini` view, a channel's sender, an operator's sink) hands
 *   out the same main handle, so handles compare by identity. Mini's
 *   `graphNode` hands out the node's mini handle, another object.
 * - **Free until asked.** A node builds its main handle the first time one
 *   is asked for.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const doubled = receiver.map((n) => n * 2);
 * const source = receiver.meta.node();
 *
 * assertEquals(doubled.meta.node().sources(), [source]);
 * assertEquals(source.listeners()[0]?.isOperator(), true);
 * doubled.close();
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
	 * The nodes it reads, one per link, in the order they attached, as main
	 * handles: an operator's source, and the arms and inners nun's own
	 * combinators follow. Empty for a channel.
	 */
	readonly sources: () => readonly GraphNode[];
	/**
	 * What reads it now, one per observer attached, in the order they
	 * attached, as main `Listener`s: `Operator({ node })` for an operator
	 * feeding `node`, a main handle, and `Subscriber()` for a subscription.
	 * As many as its audience's `observers()`.
	 */
	readonly listeners: () => readonly Listener<GraphNode>[];
	/** Whether its stream has ended, so it refuses every later signal. */
	readonly ended: () => boolean;
}

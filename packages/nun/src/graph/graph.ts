/**
 * nun's event graph, read-only: a {@linkcode GraphNode} handle per node,
 * a representation of it, never a way in.
 *
 * @module
 */

import type { Listener } from "@/src/listener/main/mod.ts";

/**
 * A node of nun's event graph, read-only: what it reads (`sources()`), what
 * reads it (`listeners()`) and whether it has ended, each read as it is
 * now. Get one with mini's `graphNode(view)` or main's `view.meta.node()`.
 *
 * - **A representation, never a way in.** A handle is a frozen plain
 *   object whose members are closures returning plain data or other
 *   handles. Nothing reachable from it, by any route, reflection
 *   included, is a node, a receiver, a sender, a subscription, an
 *   operator's sink or an observer: seeing a private upstream channel
 *   grants no way to subscribe to it, send to it or close it.
 * - **One per node.** Every view of a node (a receiver, its
 *   `Receiver.fromMini` view, a channel's sender, an operator's sink) hands
 *   out the same handle, so handles compare by identity.
 * - **Free until asked.** A node builds its handle the first time one is
 *   asked for; reading the graph allocates only the arrays it returns.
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
	readonly listeners: () => readonly Listener[];
	/** Whether its stream has ended, so it refuses every later signal. */
	readonly ended: () => boolean;
}

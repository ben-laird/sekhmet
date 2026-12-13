/**
 * A view's node in nun's event graph: `graphNode`.
 *
 * @module
 */

import type { GraphNode } from "@/src/graph/graph.ts";
import { nodeOf } from "@/src/graph/handle.ts";
import { GRAPH_KEY, PLACE } from "@/src/kernel/nun.ts";
import type { Sender } from "@/src/sender/mini/sender.ts";
import { audience } from "./audience.ts";
import type { Receiver } from "./core.ts";
import type { OperatorSink } from "./operator.ts";

/**
 * A view's node in nun's event graph: a read-only {@linkcode GraphNode}
 * handle, a representation of the node, never a way in. It reads the view,
 * never acts on it, and every view of one node hands out the same handle.
 *
 * - **A receiver's** is the node it reads: a channel's, or an operator's
 *   output.
 * - **A sender's** is the node it delivers into: a channel's sender, its
 *   receiver's node; a self-built sender, the node its audience counts. A
 *   derived sender (`preprocess`, `filter`, `fanOut`) is no node of its
 *   own, so its is its origin's.
 * - **An operator's sink's** is the operator's output.
 *
 * The handle is the same object main's `view.meta.node()` hands out, so
 * its `listeners()` are main `Listener`s, which the mini functions read
 * too.
 *
 * @param view The receiver, sender or operator's sink
 * @returns Its node's handle
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { channel, close, graphNode, map } from "@sekhmet/nun/receiver/mini";
 * import { isOperator } from "@sekhmet/nun/listener/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const doubled = map(receiver, (n) => n * 2);
 * const source = graphNode(receiver);
 *
 * assertEquals(graphNode(sender), source);
 * assertEquals(graphNode(doubled).sources(), [source]);
 * assertEquals(source.listeners().map(isOperator), [true]);
 * close(doubled);
 * assertEquals(source.listeners(), []);
 * ```
 */
export function graphNode(
	view: Receiver<unknown, unknown> | Sender<never> | OperatorSink<never, never>,
): GraphNode {
	return nodeOf(audience(view)[PLACE](GRAPH_KEY));
}

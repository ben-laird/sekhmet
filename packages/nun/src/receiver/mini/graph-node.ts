/**
 * A view's node in nun's event graph: `graphNode`.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import type { GraphNode } from "@/src/graph/mini/graph.ts";
import { miniNodeOf } from "@/src/graph/mini/handle.ts";
import { CENSUS, GRAPH_KEY, PLACE } from "@/src/kernel/nun.ts";
import { Receiver } from "./core.ts";
import type { OperatorSink } from "./operator.ts";

/**
 * A view's node in nun's event graph: a read-only {@linkcode GraphNode}
 * handle, a representation of the node, never a way in. It reads the view,
 * never acts on it, and every view of one node hands out the same handle.
 *
 * - **A receiver's** is the node it reads: a channel's, or an operator's
 *   output.
 * - **An operator's sink's** is the operator's output.
 *
 * A sender is no node in the graph, so it has none: a channel's node is
 * reached through its receiver. So wherever a node is offered, its
 * `listeners()` are as many as the view's `audience(view).observers()`.
 *
 * The handle is mini: its `listeners()` are mini `Listener`s and its
 * `sources()` mini handles, on a main view too. Main's `view.meta.node()`
 * hands out the node's main handle, another object.
 *
 * @param view The receiver or operator's sink
 * @returns Its node's handle
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { channel, close, graphNode, map } from "@sekhmet/nun/receiver/mini";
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
export function graphNode(
	view: Receiver<unknown, unknown> | OperatorSink<never, never>,
): GraphNode {
	if (view instanceof Receiver) {
		return miniNodeOf(getStructParams(view)[CENSUS].place(GRAPH_KEY));
	}
	return miniNodeOf(view[PLACE](GRAPH_KEY));
}

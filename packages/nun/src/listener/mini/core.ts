/**
 * The `Listener` class, its `Operator` and `Subscriber` constructors, and
 * the `OperatorListener` an `Operator` carries.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * What an `Operator` listener carries: the handle of the node the operator
 * feeds, a representation of it, never a way in. Its handle is of the
 * form the listener came from: mini's `graphNode` lists mini handles, and
 * main's `meta.node()` main ones.
 *
 * @template N The type of the handle: mini's or main's `GraphNode`
 *
 * @example
 * ```ts
 * import type { GraphNode } from "@sekhmet/nun/graph/mini";
 * import type { OperatorListener } from "@sekhmet/nun/listener/mini";
 *
 * const describe = ({ node }: OperatorListener<GraphNode>): number => {
 * 	return node.sources().length;
 * };
 * ```
 */
export interface OperatorListener<out N> {
	/** The handle of the node the operator feeds: its output. */
	readonly node: N;
}

/**
 * The variant types for a Listener:
 * - `Operator`: an operator reads the node, feeding the node it carries;
 * - `Subscriber`: a plain subscription, or an edge a user's operator opened
 *   in `start`, feeding no node nun knows of.
 */
type Variants<N> = Split<{
	Operator: [operator: OperatorListener<N>];
	Subscriber: [];
}>;

export type { Variants as ListenerVariants };

/**
 * One observer attached to a node, as a graph handle's `listeners()` lists
 * it: an `Operator({ node })`, whose output is `node`, or a `Subscriber()`.
 * A node's listeners are as many as its audience's `observers()`.
 *
 * @template N The type of the handle an `Operator` carries: mini's
 *   `GraphNode` from mini's `graphNode`, main's from main's `meta.node()`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import type { GraphNode } from "@sekhmet/nun/graph/mini";
 * import { type Listener, Subscriber } from "@sekhmet/nun/listener/mini";
 *
 * const describe = (listener: Listener<GraphNode>): string => {
 * 	return match(listener)({
 * 		Operator: ({ node }) => `an operator with ${node.listeners().length} listening`,
 * 		Subscriber: () => "a subscriber",
 * 	});
 * };
 *
 * assertEquals(describe(Subscriber()), "a subscriber");
 * ```
 */
export class Listener<out N> extends Enum<Variants<N>> {}

/**
 * Constructs the listener of an operator reading a node (the `Operator`
 * variant).
 *
 * @template N The type of the handle
 * @param operator The handle of the node the operator feeds
 * @returns An `Operator` listener
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { channel, graphNode, map } from "@sekhmet/nun/receiver/mini";
 * import { isOperator, Operator } from "@sekhmet/nun/listener/mini";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const listener = Operator({ node: graphNode(map(receiver, (n) => n * 2)) });
 * assertEquals(isOperator(listener), true);
 * ```
 */
export function Operator<N>(operator: OperatorListener<N>): Listener<N> {
	return new Listener("Operator", operator);
}

/**
 * Constructs the listener of a plain subscription (the `Subscriber`
 * variant).
 *
 * @template N The type of the handle an `Operator` would carry; a
 *   `Subscriber` carries none, so it fits a list of any
 * @returns A `Subscriber` listener
 *
 * @example
 * ```ts
 * import type { GraphNode } from "@sekhmet/nun/graph/mini";
 * import { type Listener, Subscriber } from "@sekhmet/nun/listener/mini";
 *
 * const listener: Listener<GraphNode> = Subscriber();
 * ```
 */
export function Subscriber<N = never>(): Listener<N> {
	return new Listener("Subscriber");
}

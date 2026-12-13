/**
 * The `Listener` class, its `Operator` and `Subscriber` constructors, and
 * the `OperatorListener` an `Operator` carries.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { GraphNode } from "@/src/graph/graph.ts";

/**
 * What an `Operator` listener carries: the handle of the node the operator
 * feeds, a representation of it, never a way in.
 *
 * @example
 * ```ts
 * import type { OperatorListener } from "@sekhmet/nun/listener/mini";
 *
 * const describe = ({ node }: OperatorListener): number => node.sources().length;
 * ```
 */
export interface OperatorListener {
	/** The handle of the node the operator feeds: its output. */
	readonly node: GraphNode;
}

/**
 * The variant types for a Listener:
 * - `Operator`: an operator reads the node, feeding the node it carries;
 * - `Subscriber`: a plain subscription, or an edge a user's operator opened
 *   in `start`, feeding no node nun knows of.
 */
type Variants = Split<{
	Operator: [operator: OperatorListener];
	Subscriber: [];
}>;

export type { Variants as ListenerVariants };

/**
 * One observer attached to a node, as a graph handle's `listeners()` lists
 * it: an `Operator({ node })`, whose output is `node`, or a `Subscriber()`.
 * A node's listeners are as many as its audience's `observers()`.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { type Listener, Subscriber } from "@sekhmet/nun/listener/mini";
 *
 * const describe = (listener: Listener): string => {
 * 	return match(listener)({
 * 		Operator: ({ node }) => `an operator with ${node.listeners().length} listening`,
 * 		Subscriber: () => "a subscriber",
 * 	});
 * };
 *
 * assertEquals(describe(Subscriber()), "a subscriber");
 * ```
 */
export class Listener extends Enum<Variants> {}

/**
 * Constructs the listener of an operator reading a node (the `Operator`
 * variant).
 *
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
export function Operator(operator: OperatorListener): Listener {
	return new Listener("Operator", operator);
}

/**
 * Constructs the listener of a plain subscription (the `Subscriber`
 * variant).
 *
 * @returns A `Subscriber` listener
 *
 * @example
 * ```ts
 * import { type Listener, Subscriber } from "@sekhmet/nun/listener/mini";
 *
 * const listener: Listener = Subscriber();
 * ```
 */
export function Subscriber(): Listener {
	return new Listener("Subscriber");
}

/**
 * Testing a listener: `isOperator`, `isOperatorAnd` and `isSubscriber`.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Listener, ListenerVariants, OperatorListener } from "./core.ts";

/**
 * Checks whether an operator is the listener.
 *
 * @param self The listener to check
 * @returns Whether it is `Operator`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOperator, Subscriber } from "@sekhmet/nun/listener/mini";
 *
 * assertEquals(isOperator(Subscriber()), false);
 * ```
 */
export function isOperator<N>(
	self: Listener<N>,
): self is Enum<Isolate<ListenerVariants<N>, "Operator">> & Listener<N> {
	return isolate(self, "Operator");
}

/**
 * Checks whether an operator is the listener, and what it carries
 * satisfies a predicate.
 *
 * @param self The listener to check
 * @param predicate Tests what the operator carries
 * @returns Whether it is `Operator` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import type { GraphNode } from "@sekhmet/nun/graph/mini";
 * import { isOperatorAnd, Subscriber } from "@sekhmet/nun/listener/mini";
 *
 * const listener = Subscriber<GraphNode>();
 * assertEquals(isOperatorAnd(listener, ({ node }) => node.ended()), false);
 * ```
 */
export function isOperatorAnd<N>(
	self: Listener<N>,
	predicate: (operator: OperatorListener<N>) => boolean,
): self is Enum<Isolate<ListenerVariants<N>, "Operator">> & Listener<N> {
	return isolateAnd(self, "Operator", predicate);
}

/**
 * Checks whether a plain subscription is the listener.
 *
 * @param self The listener to check
 * @returns Whether it is `Subscriber`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSubscriber, Subscriber } from "@sekhmet/nun/listener/mini";
 *
 * assertEquals(isSubscriber(Subscriber()), true);
 * ```
 */
export function isSubscriber<N>(
	self: Listener<N>,
): self is Enum<Isolate<ListenerVariants<N>, "Subscriber">> & Listener<N> {
	return isolate(self, "Subscriber");
}

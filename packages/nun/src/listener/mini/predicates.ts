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
export function isOperator(
	self: Listener,
): self is Enum<Isolate<ListenerVariants, "Operator">> & Listener {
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
 * import { isOperatorAnd, Subscriber } from "@sekhmet/nun/listener/mini";
 *
 * assertEquals(isOperatorAnd(Subscriber(), ({ node }) => node.ended()), false);
 * ```
 */
export function isOperatorAnd(
	self: Listener,
	predicate: (operator: OperatorListener) => boolean,
): self is Enum<Isolate<ListenerVariants, "Operator">> & Listener {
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
export function isSubscriber(
	self: Listener,
): self is Enum<Isolate<ListenerVariants, "Subscriber">> & Listener {
	return isolate(self, "Subscriber");
}

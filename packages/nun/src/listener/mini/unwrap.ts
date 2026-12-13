/**
 * Taking what a listener holds, or panicking: `expectOperator` and
 * `unwrapOperator`.
 *
 * @module
 */

import { assertIsolated, union } from "@sekhmet/enum/core/mini";
import type { Listener, OperatorListener } from "./core.ts";

/**
 * Takes what an operator listener carries, or panics with `message`.
 *
 * @param self The listener
 * @param message The panic's message when it is not `Operator`
 * @returns What the operator carries: the handle of its output
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Subscriber`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { channel, graphNode, map } from "@sekhmet/nun/receiver/mini";
 * import { expectOperator, Operator } from "@sekhmet/nun/listener/mini";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const doubled = graphNode(map(receiver, (n) => n * 2));
 * assertEquals(expectOperator(Operator({ node: doubled }), "an operator").node, doubled);
 * ```
 */
export function expectOperator<N>(
	self: Listener<N>,
	message: string,
): OperatorListener<N> {
	assertIsolated(self, "Operator", message);
	return union(self);
}

/**
 * Takes what an operator listener carries, or panics.
 *
 * @param self The listener
 * @returns What the operator carries: the handle of its output
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Subscriber`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { channel, graphNode, map } from "@sekhmet/nun/receiver/mini";
 * import { Operator, unwrapOperator } from "@sekhmet/nun/listener/mini";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const doubled = graphNode(map(receiver, (n) => n * 2));
 * assertEquals(unwrapOperator(Operator({ node: doubled })).node, doubled);
 * ```
 */
export function unwrapOperator<N>(self: Listener<N>): OperatorListener<N> {
	return expectOperator(self, "Listener unwrapOperator failed!");
}

/**
 * Reading what a listener holds: `operator`, as an `Option`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Listener, OperatorListener } from "./core.ts";

/**
 * Reads what an operator listener carries: the handle of its output.
 *
 * @param self The listener to read
 * @returns `Some(operator)` for `Operator`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone } from "@sekhmet/enum/option/mini";
 * import { operator, Subscriber } from "@sekhmet/nun/listener/mini";
 *
 * assertEquals(isNone(operator(Subscriber())), true);
 * ```
 */
export function operator<N>(self: Listener<N>): Option<OperatorListener<N>> {
	return match(self)({
		Operator: (operator) => Some(operator),
		Subscriber: () => None<OperatorListener<N>>(),
	});
}

/**
 * The `SubscriptionStatus` class and its `Active`, `Ended` and
 * `Unsubscribed` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import { invariant } from "@sekhmet/workflow/invariant";
import type { Signal, Terminal } from "@/src/signal/mini/core.ts";
import { isTerminal } from "@/src/signal/mini/predicates.ts";

/**
 * The variant types for a SubscriptionStatus:
 * - `Active`: the subscription still hears its receiver;
 * - `Ended`: a terminal reached it, which it holds;
 * - `Unsubscribed`: its subscriber closed it first;
 * - `Panicked`: its observer threw, so it was unsubscribed; it holds what
 *   was thrown.
 */
type Variants<E> = Split<{
	Active: [];
	Ended: [terminal: Terminal<E>];
	Unsubscribed: [];
	Panicked: [payload: unknown];
}>;

export type { Variants as SubscriptionStatusVariants };

/**
 * Where a subscription is, queryable at any time. It leads the stream: a
 * terminal ends the subscription before its observer hears it, so the
 * observer already reads `Ended` while it handles the terminal.
 *
 * @template E The type of the error a failure holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Done } from "@sekhmet/nun/signal/mini";
 * import { Active, Ended, type SubscriptionStatus } from "@sekhmet/nun/status/mini";
 *
 * const describe = (status: SubscriptionStatus): string =>
 * 	match(status)({
 * 		Active: () => "active",
 * 		Ended: () => "ended",
 * 		Unsubscribed: () => "unsubscribed",
 * 		Panicked: () => "panicked",
 * 	});
 *
 * assertEquals(describe(Active()), "active");
 * assertEquals(describe(Ended(Done())), "ended");
 * ```
 */
export class SubscriptionStatus<out E = never> extends Enum<Variants<E>> {}

/**
 * Constructs the status of a subscription that still hears its receiver
 * (the `Active` variant).
 *
 * @template E The type of the error a failure holds
 * @returns An `Active` status
 *
 * @example
 * ```ts
 * import { Active, type SubscriptionStatus } from "@sekhmet/nun/status/mini";
 *
 * const status: SubscriptionStatus = Active();
 * ```
 */
export function Active<E = never>(): SubscriptionStatus<E> {
	return new SubscriptionStatus<E>("Active");
}

/**
 * Constructs the status of a subscription a terminal reached (the `Ended`
 * variant). It takes any `Signal<never>`, which `Done()`, `Failed(error)`
 * and `Closed(closing)` are, and holds it as a {@linkcode Terminal}; a
 * `Next` (which no `Signal<never>` can be without a cast) panics.
 *
 * @template E The type of the error a failure holds
 * @param terminal The terminal that reached it
 * @returns An `Ended` status holding `terminal`
 *
 * @example
 * ```ts
 * import { Closed } from "@sekhmet/nun/signal/mini";
 * import { Ended, type SubscriptionStatus } from "@sekhmet/nun/status/mini";
 *
 * const status: SubscriptionStatus = Ended(Closed({ by: "sender" }));
 * ```
 */
export function Ended<E = never>(
	terminal: Signal<never, E>,
): SubscriptionStatus<E> {
	invariant(isTerminal(terminal), {
		expectedBehavior: "a subscription should end only with a terminal",
	});
	const held: Terminal<E> = terminal;
	return new SubscriptionStatus<E>("Ended", held);
}

/**
 * Constructs the status of a subscription its subscriber closed (the
 * `Unsubscribed` variant).
 *
 * @template E The type of the error a failure holds
 * @returns An `Unsubscribed` status
 *
 * @example
 * ```ts
 * import { type SubscriptionStatus, Unsubscribed } from "@sekhmet/nun/status/mini";
 *
 * const status: SubscriptionStatus = Unsubscribed();
 * ```
 */
export function Unsubscribed<E = never>(): SubscriptionStatus<E> {
	return new SubscriptionStatus<E>("Unsubscribed");
}

/**
 * Constructs the status of a subscription whose observer threw (the
 * `Panicked` variant): the panic was reported through the runtime's hook,
 * and the subscription was unsubscribed.
 *
 * @template E The type of the error a failure holds
 * @param payload What the observer threw
 * @returns A `Panicked` status holding `payload`
 *
 * @example
 * ```ts
 * import { Panicked, type SubscriptionStatus } from "@sekhmet/nun/status/mini";
 *
 * const status: SubscriptionStatus = Panicked(new Error("observer bug"));
 * ```
 */
export function Panicked<E = never>(payload: unknown): SubscriptionStatus<E> {
	return new SubscriptionStatus<E>("Panicked", payload);
}

/**
 * The `SubscriptionStatus` class and its `Active`, `Ended` and
 * `Unsubscribed` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import type { Ending } from "@/src/ending/mini/core.ts";

/**
 * The variant types for a SubscriptionStatus:
 * - `Active`: the subscription still hears its receiver;
 * - `Ended`: the stream's end reached it, and it holds that end's outcome;
 *   `Ended(Panicked(payload))` when a bug upstream threw, or its own
 *   observer did;
 * - `Unsubscribed`: its subscriber closed it first.
 *
 * @template R The type of the end
 */
type Variants<R> = Split<{
	Active: [];
	Ended: [outcome: Outcome<R>];
	Unsubscribed: [];
}>;

export type { Variants as SubscriptionStatusVariants };

/**
 * Where a subscription is, queryable at any time. It leads the stream: an
 * end ends the subscription before its observer hears it, so the observer
 * already reads `Ended` while it handles the `Ended` signal.
 *
 * @template R The type of the end, `Ending` by default
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Active, Ended, type SubscriptionStatus } from "@sekhmet/nun/status/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * const describe = (status: SubscriptionStatus): string => {
 * 	return match(status)({
 * 		Active: () => "active",
 * 		Ended: () => "ended",
 * 		Unsubscribed: () => "unsubscribed",
 * 	});
 * };
 *
 * assertEquals(describe(Active()), "active");
 * assertEquals(describe(Ended(Ok(Done()))), "ended");
 * ```
 */
export class SubscriptionStatus<out R = Ending> extends Enum<Variants<R>> {}

/**
 * Constructs the status of a subscription that still hears its receiver
 * (the `Active` variant).
 *
 * @template R The type of the end
 * @returns An `Active` status
 *
 * @example
 * ```ts
 * import { Active, type SubscriptionStatus } from "@sekhmet/nun/status/mini";
 *
 * const status: SubscriptionStatus = Active();
 * ```
 */
export function Active<R = Ending>(): SubscriptionStatus<R> {
	return new SubscriptionStatus<R>("Active");
}

/**
 * Constructs the status of a subscription the stream's end reached (the
 * `Ended` variant), holding that end's outcome.
 *
 * @template R The type of the end, inferred from `outcome`
 * @param outcome How the stream ended for it
 * @returns An `Ended` status
 *
 * @example
 * ```ts
 * import { Closed } from "@sekhmet/nun/ending/mini";
 * import { Ended, type SubscriptionStatus } from "@sekhmet/nun/status/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * const status: SubscriptionStatus = Ended(Ok(Closed({ by: "sender" })));
 * ```
 */
export function Ended<R = Ending>(outcome: Outcome<R>): SubscriptionStatus<R> {
	return new SubscriptionStatus<R>("Ended", outcome);
}

/**
 * Constructs the status of a subscription its subscriber closed (the
 * `Unsubscribed` variant).
 *
 * @template R The type of the end
 * @returns An `Unsubscribed` status
 *
 * @example
 * ```ts
 * import { type SubscriptionStatus, Unsubscribed } from "@sekhmet/nun/status/mini";
 *
 * const status: SubscriptionStatus = Unsubscribed();
 * ```
 */
export function Unsubscribed<R = Ending>(): SubscriptionStatus<R> {
	return new SubscriptionStatus<R>("Unsubscribed");
}

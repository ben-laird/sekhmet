/**
 * Tree-shakable `SubscriptionStatus`: where a subscription is, `Active()`,
 * `Ended(outcome)` or `Unsubscribed()`; for method chaining, import
 * `@sekhmet/nun/status` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, isClosedAnd } from "@sekhmet/nun/ending/mini";
 * import { Ended, isEndedAnd } from "@sekhmet/nun/status/mini";
 * import { isOkAnd, Ok } from "@sekhmet/panic/outcome/mini";
 *
 * const status = Ended(Ok(Closed({ by: "receiver" })));
 * const byReceiver = isEndedAnd(status, (outcome) => {
 * 	return isOkAnd(outcome, (ending) => isClosedAnd(ending, ({ by }) => by === "receiver"));
 * });
 *
 * assertEquals(byReceiver, true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./match.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";

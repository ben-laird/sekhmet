/**
 * Tree-shakable `SubscriptionStatus`: where a subscription is, `Active()`,
 * `Ended(terminal)` or `Unsubscribed()`; for method chaining, import
 * `@sekhmet/nun/status` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, isClosedAnd } from "@sekhmet/nun/signal/mini";
 * import { Ended, isEndedAnd } from "@sekhmet/nun/status/mini";
 *
 * const status = Ended(Closed({ by: "receiver" }));
 *
 * assertEquals(
 * 	isEndedAnd(status, (t) => isClosedAnd(t, ({ by }) => by === "receiver")),
 * 	true,
 * );
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";

/**
 * The `Subscription`: one subscriber's lightweight handle on a receiver,
 * its own lifetime, with a status it can query at any time.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import type { Subscription } from "@sekhmet/nun/subscription";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const subscription: Subscription = receiver.subscribe(() => {});
 * subscription.close();
 * assertEquals(subscription.status().isUnsubscribed(), true);
 * ```
 *
 * @module
 */

export * from "./subscription.ts";

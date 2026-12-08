/**
 * The mini `Subscription`: one subscriber's lightweight handle on a
 * receiver, its own lifetime, with a mini status it can query at any time.
 *
 * @example
 * ```ts
 * import { channel, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { isUnsubscribed } from "@sekhmet/nun/status/mini";
 * import type { Subscription } from "@sekhmet/nun/subscription/mini";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * const subscription: Subscription = subscribe(receiver, () => {});
 * subscription.close();
 * assertEquals(isUnsubscribed(subscription.status()), true);
 * ```
 *
 * @module
 */

export * from "./subscription.ts";

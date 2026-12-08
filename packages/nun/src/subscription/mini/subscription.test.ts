/**
 * The mini Subscription: mini's subscribe hands it out, and its status is
 * mini, even on a main receiver.
 */

import { unionKinds } from "@sekhmet/enum/core/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import * as nun from "@/src/channel/channel.ts";
import { channel } from "@/src/receiver/mini/channel.ts";
import { close, subscribe } from "@/src/receiver/mini/core.ts";
import * as statuses from "@/src/status/main/mod.ts";
import { isEnded, isUnsubscribed } from "@/src/status/mini/predicates.ts";
import * as subscriptions from "@/src/subscription/main/mod.ts";

Deno.test("mini's subscribe hands out a mini subscription with a mini status", () => {
	// Given: a mini channel with a subscriber
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const subscription = subscribe(receiver, () => {});

	// When: the stream ends
	sender.done();

	// Then: the subscription and its status are mini, and it ended
	assertEquals(
		subscription instanceof subscriptions.Subscription,
		false,
		"the subscription should be mini",
	);

	assertEquals(
		subscription.status() instanceof statuses.SubscriptionStatus,
		false,
		"its status should be mini",
	);

	assertEquals(isEnded(subscription.status()), true, "it should have ended");
});

Deno.test("mini's subscribe on a main receiver still hands out a mini status", () => {
	// Given: a main channel's receiver, subscribed through mini
	const { receiver } = nun.channel<number>({ panics: definePanicRuntime() });
	const subscription = subscribe(receiver, () => {});

	// When: the subscription closes
	subscription.close();

	// Then: its status is mini, and Unsubscribed
	assertEquals(
		subscription.status() instanceof statuses.SubscriptionStatus,
		false,
		"its status should be mini",
	);

	assertEquals(
		isUnsubscribed(subscription.status()),
		true,
		"it should be unsubscribed",
	);
});

Deno.test("closing a mini receiver ends its mini subscriptions", () => {
	// Given: a mini channel with a subscriber
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const subscription = subscribe(receiver, () => {});

	// When: the receiver closes
	close(receiver);

	// Then: the subscription ended with the close
	assertEquals(
		unionKinds(subscription.status()),
		"Ended",
		"the subscription should end with the close",
	);
});

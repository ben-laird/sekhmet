/**
 * The mini Subscription: mini's subscribe hands it out, and its status is
 * mini, even on a main receiver. Its `ended` dispatches the final status
 * once, `Ended(outcome)` or `Unsubscribed()`, leading the cleanups, the
 * observer's `Ended` and the presence's `Left`.
 */

import {
	type Eliminate,
	type Enum,
	match,
	unionKinds,
} from "@sekhmet/enum/core/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { isPanicked } from "@sekhmet/panic/outcome/mini";
import { assertEquals } from "@std/assert";
import * as nun from "@/src/channel/channel.ts";
import type { Ending } from "@/src/ending/mini/core.ts";
import { count, isLeft } from "@/src/presence/mini/mod.ts";
import { channel } from "@/src/receiver/mini/channel.ts";
import { close, type Receiver, subscribe } from "@/src/receiver/mini/core.ts";
import { presence } from "@/src/receiver/mini/presence.ts";
import type { Sender } from "@/src/sender/mini/sender.ts";
import * as signals from "@/src/signal/mini/mod.ts";
import * as statuses from "@/src/status/main/mod.ts";
import type {
	SubscriptionStatus,
	SubscriptionStatusVariants,
} from "@/src/status/mini/core.ts";
import {
	isEnded,
	isEndedAnd,
	isUnsubscribed,
} from "@/src/status/mini/predicates.ts";
import * as subscriptions from "@/src/subscription/main/mod.ts";
import type { Subscription } from "./subscription.ts";

/** A subscription's final status: what its `ended` dispatches. */
type Finished = Enum<Eliminate<SubscriptionStatusVariants<Ending>, "Active">> &
	SubscriptionStatus<Ending>;

/**
 * How a finished subscription reads, as a short label: `done`,
 * `closed by <closer>`, `panicked` or `unsubscribed`.
 */
function label(end: Finished): string {
	return match(end)({
		Ended: (outcome) => {
			return match(outcome)({
				Ok: (ending) => {
					return match(ending)({
						Done: () => "done",
						Closed: ({ by }) => `closed by ${by}`,
					});
				},
				Panicked: () => "panicked",
			});
		},
		Unsubscribed: () => "unsubscribed",
	});
}

/** Records each final status a subscription's `ended` dispatches. */
function endedLog(subscription: Subscription): Finished[] {
	const log: Finished[] = [];
	subscription.ended.whenDispatched((end) => void log.push(end));
	return log;
}

/**
 * Logs `left, <count> remain` into `steps` each time a subscriber leaves
 * `receiver`. Call it once something has joined, so its greeting is a
 * `Joined`.
 */
function logLeaves({
	receiver,
	steps,
}: {
	readonly receiver: Receiver<number>;
	readonly steps: string[];
}): void {
	subscribe(presence(receiver), (signal) => {
		signals.inspect(signal, (event) => {
			if (isLeft(event)) steps.push(`left, ${count(event)} remain`);
		});
	});
}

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

/** Each way a stream can end, and how a subscription's `ended` reads it. */
const STREAM_ENDS: readonly {
	readonly name: string;
	readonly end: (endpoints: {
		readonly sender: Sender<number>;
		readonly receiver: Receiver<number>;
	}) => void;
	readonly expected: string;
}[] = [
	{ name: "done", end: ({ sender }) => void sender.done(), expected: "done" },
	{
		name: "the sender's close",
		end: ({ sender }) => sender.close(),
		expected: "closed by sender",
	},
	{
		name: "the receiver's close",
		end: ({ receiver }) => close(receiver),
		expected: "closed by receiver",
	},
];

for (const { name, end, expected } of STREAM_ENDS) {
	Deno.test(`ended dispatches Ended with the stream's end on ${name}`, () => {
		// Given: a subscription and a listener on its ended
		const { sender, receiver } = channel<number>({
			panics: definePanicRuntime(),
		});
		const subscription = subscribe(receiver, () => {});
		const log = endedLog(subscription);

		// When: the stream ends
		end({ sender, receiver });

		// Then: ended dispatched once, with the stream's end, as a mini status
		assertEquals(log.map(label), [expected], `ended should read ${expected}`);

		assertEquals(
			log[0] instanceof statuses.SubscriptionStatus,
			false,
			"the final status should be mini",
		);
	});
}

Deno.test("ended dispatches Unsubscribed once on close, however often it closes", () => {
	// Given: a subscription and a listener on its ended
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const subscription = subscribe(receiver, () => {});
	const log = endedLog(subscription);

	// When: it closes twice, then the stream ends
	subscription.close();
	subscription.close();
	sender.done();

	// Then: ended dispatched Unsubscribed, once; the later end changes nothing
	assertEquals(log.map(label), ["unsubscribed"], "ended should dispatch once");
});

Deno.test("ended dispatches Unsubscribed inside the close when the observer closes its own subscription", () => {
	// Given: an observer that closes its own subscription on each value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const steps: string[] = [];
	const subscription = subscribe(receiver, (_signal, self) => {
		steps.push("heard");
		self.close();
		steps.push("closed");
	});
	subscription.ended.whenDispatched((end) => void steps.push(label(end)));

	// When: two values arrive
	sender.send(1);
	sender.send(2);

	// Then: ended dispatched inside the close, and the second value went
	// unheard
	assertEquals(
		steps,
		["heard", "unsubscribed", "closed"],
		"ended should dispatch inside the observer's close",
	);
});

Deno.test("ended dispatches Ended(Panicked) when the observer throws, after the hook reports it", () => {
	// Given: a runtime whose hook logs, and an observer that throws
	const panics = definePanicRuntime();
	const steps: string[] = [];
	panics.setHook(() => void steps.push("reported"));
	const { sender, receiver } = channel<number>({ panics });
	const subscription = subscribe(receiver, () => {
		throw new TypeError("sink bug");
	});
	const log = endedLog(subscription);
	subscription.ended.whenDispatched((end) => void steps.push(label(end)));

	// When: a value arrives
	sender.send(1);

	// Then: the hook reported the panic once, then ended dispatched it
	assertEquals(
		steps,
		["reported", "panicked"],
		"the hook should report the panic, then ended dispatch it",
	);

	assertEquals(
		log.map((end) => isEndedAnd(end, isPanicked)),
		[true],
		"the final status should be Ended(Panicked)",
	);
});

Deno.test("on a stream that already ended, ended has dispatched when subscribe returns", () => {
	// Given: a stream that already ended
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	sender.done();

	// When: a subscriber arrives, and listens to ended after subscribe returns
	const subscription = subscribe(receiver, () => {});
	const log = endedLog(subscription);

	// Then: the late listener hears the end at once
	assertEquals(
		log.map(label),
		["done"],
		"a late listener should hear the end at once",
	);
});

Deno.test("on a stream end, ended leads the cleanups, the observer's Ended and the presence's Left", () => {
	// Given: a subscription whose ended, cleanups and observer, and its
	// receiver's presence, all log into one list
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const steps: string[] = [];
	const subscription = subscribe(receiver, (signal) => {
		if (signals.isEnded(signal)) steps.push("observer heard Ended");
	});
	logLeaves({ receiver, steps });
	subscription.lifetime().defer(() => void steps.push("cleanup"));
	subscription.ended.whenDispatched((end) => {
		steps.push(
			`ended ${label(end)}, status ${unionKinds(subscription.status())}`,
		);
	});

	// When: the stream ends
	sender.done();

	// Then: ended came first, with the status already Ended, then the
	// cleanups, the observer, and last the presence heard it leave
	assertEquals(
		steps,
		[
			"ended done, status Ended",
			"cleanup",
			"observer heard Ended",
			"left, 0 remain",
		],
		"ended should lead the cleanups, the observer and the presence",
	);
});

Deno.test("on a close, ended leads the cleanups and the presence's Left", () => {
	// Given: a subscription whose ended and cleanups, and its receiver's
	// presence, all log into one list
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const steps: string[] = [];
	const subscription = subscribe(receiver, () => {});
	logLeaves({ receiver, steps });
	subscription.lifetime().defer(() => void steps.push("cleanup"));
	subscription.ended.whenDispatched((end) => {
		steps.push(
			`ended ${label(end)}, status ${unionKinds(subscription.status())}`,
		);
	});

	// When: the subscription closes
	subscription.close();

	// Then: ended came first, with the status already Unsubscribed, then the
	// cleanups, then the presence's Left
	assertEquals(
		steps,
		["ended unsubscribed, status Unsubscribed", "cleanup", "left, 0 remain"],
		"ended should lead the cleanups and the presence",
	);
});

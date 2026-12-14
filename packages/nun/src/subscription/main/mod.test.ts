/**
 * The Subscription: an observer's place on a receiver, with a status that
 * leads the stream, a lifetime of its own, and `ended`, which dispatches
 * its final status, a main one, once. Variants are named through
 * enum core's mini `unionKinds`, reached through a namespace import, since
 * the main values have no method for it.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Lifetime } from "@sekhmet/lifetime";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { channel } from "@/src/channel/channel.ts";
import { SubscriptionStatus } from "@/src/status/main/mod.ts";
import type { FinalStatus, Subscription } from "./mod.ts";

/** The final status a subscription's `ended` has dispatched; panics if it hasn't. */
function finalStatus(subscription: Subscription): FinalStatus {
	return subscription.ended.poll().expectReady("ended should have dispatched");
}

Deno.test("a subscription is Active until an end ends it, and its status leads the stream", () => {
	// Given: a subscriber that reads its own status as it hears each signal
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const seen: string[] = [];
	const subscription = receiver.subscribe((signal) => {
		seen.push(
			`${core.unionKinds(signal)} while ${core.unionKinds(subscription.status())}`,
		);
	});

	// When: a value and an end arrive
	sender.send(1);
	sender.close();

	// Then: it was Active for the value, and already Ended for the end
	assertEquals(
		seen,
		["Next while Active", "Ended while Ended"],
		"the status should end before the end is heard",
	);

	assertEquals(
		subscription.status().isEndedAnd((end) => end.unwrap().isClosed()),
		true,
		"the subscription should end with the end",
	);
});

Deno.test("closing a subscription unsubscribes it, idempotently, and leaves the receiver alone", () => {
	// Given: two subscribers
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const first: string[] = [];
	const second: string[] = [];
	const subscription = receiver.subscribe(
		(signal) => void first.push(core.unionKinds(signal)),
	);
	receiver.subscribe((signal) => void second.push(core.unionKinds(signal)));

	// When: the first closes twice, then a value and an end arrive
	subscription.close();
	subscription.close();
	sender.send(1);
	sender.done();

	// Then: it heard nothing and stays Unsubscribed; the other heard everything
	assertEquals(first, [], "a closed subscription should hear nothing");

	assertEquals(
		second,
		["Next", "Ended"],
		"the other subscription should hear everything",
	);

	assertInstanceOf(
		subscription.status(),
		SubscriptionStatus,
		"the status should be a main SubscriptionStatus",
	);

	assertEquals(
		subscription.status().isUnsubscribed(),
		true,
		"a closed subscription should be Unsubscribed",
	);
});

Deno.test("closing after an end keeps the end as the status", () => {
	// Given: a subscription an end ended
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const subscription = receiver.subscribe(() => {});
	sender.done();

	// When: it is closed
	subscription.close();

	// Then: the first end wins
	assertEquals(
		subscription.status().isEnded(),
		true,
		"the end should stay the status",
	);
});

Deno.test("using closes a subscription at the end of its scope", () => {
	// Given: a subscription bound with using
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard: number[] = [];
	{
		using _subscription = receiver.subscribe(() => void heard.push(1));
		sender.send(1);
	}

	// When: a value arrives after the scope
	sender.send(2);

	// Then: only the value inside the scope was heard
	assertEquals(heard, [1], "only the value inside the scope should be heard");
});

Deno.test("a subscription's lifetime can be adopted into a tree of your own", () => {
	// Given: an app lifetime that adopts a subscription's lifetime
	const panics = definePanicRuntime();
	const { sender, receiver } = channel<number>({ panics });
	const heard: number[] = [];
	const subscription = receiver.subscribe(() => void heard.push(1));
	const app = new Lifetime<undefined, "shutdown">({ value: undefined, panics });
	app.adopt({
		child: subscription.lifetime(),
		fromParent: () => undefined,
	});

	// When: the app shuts down, then a value arrives
	app.end("shutdown");
	sender.send(1);

	// Then: the subscription ended with the app, and heard nothing
	assertEquals(
		subscription.status().isUnsubscribed(),
		true,
		"the subscription should end with the app",
	);

	assertEquals(heard, [], "an ended subscription should hear nothing");
});

Deno.test("an observer that throws is unsubscribed, ended with Panicked, and the others still hear", () => {
	// Given: a quiet runtime, a throwing subscriber and a listening one
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));
	const { sender, receiver } = channel<number>({ panics });
	let calls = 0;
	const thrower = receiver.subscribe(() => {
		calls += 1;
		throw new TypeError("observer bug");
	});
	const heard: string[] = [];
	receiver.subscribe((signal) => void heard.push(core.unionKinds(signal)));

	// When: two values and an end arrive
	sender.send(1);
	sender.send(2);
	sender.done();

	// Then: the thrower ran once and was unsubscribed with a Panic caused by
	// what it threw; the panic was reported once; the other heard everything
	const payload = thrower.status().unwrapEnded().unwrapPanicked();

	assertEquals(calls, 1, "the thrower should run once");

	assertEquals(
		payload instanceof Panic && payload.cause instanceof TypeError,
		true,
		"the thrower should end with a Panic caused by what it threw",
	);

	assertEquals(reported, [payload], "the panic should be reported once");

	assertEquals(
		heard,
		["Next", "Next", "Ended"],
		"the other subscriber should hear everything",
	);
});

Deno.test("an observer that throws on the end keeps the end as its status", () => {
	// Given: a subscriber that throws when it hears the end
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<number>({ panics });
	const subscription = receiver.subscribe((signal) => {
		if (signal.isEnded()) throw new Error("bug at the end");
	});

	// When: the stream ends
	sender.done();

	// Then: the end ended it first, and the first end wins
	assertEquals(
		subscription.status().isEndedAnd((end) => end.isOk()),
		true,
		"the end should stay the status",
	);
});

Deno.test("ended dispatches a main final status, holding a main Outcome", () => {
	// Given: a subscription and a listener on its ended
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const subscription = receiver.subscribe(() => {});
	const ends: string[] = [];
	subscription.ended.whenDispatched((end) => {
		ends.push(
			core.match(end)({
				Ended: (outcome) => {
					if (outcome.isOkAnd((ending) => ending.isDone())) {
						return "done";
					}
					return "other";
				},
				Unsubscribed: () => "unsubscribed",
			}),
		);
	});

	// When: the stream ends
	sender.done();

	// Then: ended dispatched a main Ended(Ok(Done())), read with main methods
	assertEquals(ends, ["done"], "ended should dispatch the stream's end");

	assertInstanceOf(
		finalStatus(subscription),
		SubscriptionStatus,
		"the final status should be a main SubscriptionStatus",
	);
});

Deno.test("ended dispatches Ended(Panicked) when the observer throws, and the hook still reports it", () => {
	// Given: a runtime whose hook records, and an observer that throws
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));
	const { sender, receiver } = channel<number>({ panics });
	const subscription = receiver.subscribe(() => {
		throw new TypeError("sink bug");
	});
	const payloads: unknown[] = [];
	subscription.ended.whenDispatched((end) => {
		payloads.push(end.unwrapEnded().unwrapPanicked());
	});

	// When: a value arrives
	sender.send(1);

	// Then: ended dispatched the panic the hook reported, once
	assertEquals(reported.length, 1, "the hook should report the panic once");

	assertEquals(
		payloads,
		reported,
		"ended should dispatch the panic the hook reported",
	);
});

Deno.test("ended dispatches Unsubscribed when the observer closes its own subscription", () => {
	// Given: an observer that closes its own subscription on the first value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const subscription = receiver.subscribe((_signal, self) => self.close());

	// When: a value arrives
	sender.send(1);

	// Then: ended has dispatched Unsubscribed
	assertEquals(
		finalStatus(subscription).isUnsubscribed(),
		true,
		"ended should dispatch Unsubscribed",
	);
});

Deno.test("ended dispatches Unsubscribed when an adopting lifetime ends the subscription", () => {
	// Given: a subscription adopted into an app's lifetime
	const panics = definePanicRuntime();
	const { receiver } = channel<number>({ panics });
	const subscription = receiver.subscribe(() => {});
	const app = new Lifetime<undefined, "shutdown">({ value: undefined, panics });
	app.adopt({ child: subscription.lifetime(), fromParent: () => undefined });

	// When: the app shuts down
	app.end("shutdown");

	// Then: ended dispatched Unsubscribed
	assertEquals(
		finalStatus(subscription).isUnsubscribed(),
		true,
		"ended should dispatch Unsubscribed",
	);
});

Deno.test("on a stream that already ended, ended has dispatched when subscribe returns", () => {
	// Given: a stream the sender already closed
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	sender.close();

	// When: a subscriber arrives, and listens to ended after subscribe returns
	const subscription = receiver.subscribe(() => {});
	const closers: string[] = [];
	subscription.ended.whenDispatched((end) => {
		end.ended().inspect((outcome) => {
			outcome.inspect((ending) => {
				ending.closed().inspect(({ by }) => void closers.push(by));
			});
		});
	});

	// Then: the late listener heard the sender's close at once
	assertEquals(
		closers,
		["sender"],
		"a late listener should hear the end at once",
	);
});

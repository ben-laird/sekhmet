/**
 * Mini's `preprocess` and `filter`: derived senders, each its own lifetime,
 * whose `done()` and `close()` end only the view while the stream they
 * write to goes on, and whose refusals say how a stream ended.
 */

import { match } from "@sekhmet/enum/core/mini";
import { isOk, unwrapErr } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { Closed, Done, type Ending } from "@/src/ending/mini/core.ts";
import { isDone } from "@/src/ending/mini/predicates.ts";
import { count, isJoined } from "@/src/presence/mini/mod.ts";
import { audience } from "@/src/receiver/mini/audience.ts";
import { channel } from "@/src/receiver/mini/channel.ts";
import { close, type Receiver, subscribe } from "@/src/receiver/mini/core.ts";
import { isNext } from "@/src/signal/mini/predicates.ts";
import { unwrap } from "@/src/signal/mini/unwrap.ts";
import type { Sender } from "./sender.ts";
import { filter, preprocess } from "./transform.ts";

/** Records what a receiver hears: each value, and how it ended. */
function heardOn<T>(receiver: Receiver<T, Ending>): string[] {
	const heard: string[] = [];
	subscribe(receiver, (signal) => {
		heard.push(
			match(signal)({
				Next: (value) => `next ${String(value)}`,
				Ended: (outcome) => {
					return match(outcome)({
						Ok: (end) => (isDone(end) ? "done" : "closed"),
						Panicked: () => "panicked",
					});
				},
			}),
		);
	});
	return heard;
}

/**
 * Subscribes to a sender's presence, recording each event as `+count`
 * (joined) or `-count` (left), and its end as `done` or `closed`.
 */
function presenceLog(sender: Sender<never>): string[] {
	const events: string[] = [];
	subscribe(audience(sender).presence(), (signal) => {
		events.push(
			match(signal)({
				Next: (event) => `${isJoined(event) ? "+" : "-"}${count(event)}`,
				Ended: (outcome) => {
					return match(outcome)({
						Ok: (end) => (isDone(end) ? "done" : "closed"),
						Panicked: () => "panicked",
					});
				},
			}),
		);
	});
	return events;
}

/** A quiet runtime that counts the panics it reports. */
function countingRuntime(): {
	readonly panics: PanicRuntime;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook((report) => void reported.push(report));
	return { panics, reported };
}

Deno.test("preprocess runs f on each value before sending it on", () => {
	/** The word sent through the derived sender. */
	const WORD = "hello";

	// Given: a channel of numbers, and a sender of words over it
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOn(receiver);
	const words = preprocess(sender, (word: string) => word.length);

	// When: a word is sent
	const sent = words.send(WORD);

	// Then: its length reached the stream
	assertEquals(isOk(sent), true, "the send should be Ok");

	assertEquals(
		heard,
		[`next ${WORD.length}`],
		"the stream should hear f's result",
	);
});

Deno.test("closing a preprocessed sender ends only the view", () => {
	// Given: a channel and a derived sender over it
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOn(receiver);
	const doubled = preprocess(sender, (n: number) => n * 2);

	// When: the view closes, then both send
	doubled.close();
	const refused = doubled.send(1);
	const inner = sender.send(3);

	// Then: the view refuses as closed by the sender, and the stream goes on
	assertEquals(
		unwrapErr(refused),
		Closed({ by: "sender" }),
		"a send after the view closed should be Err(Closed({ by: sender }))",
	);

	assertEquals(isOk(inner), true, "the inner sender should still send");

	assertEquals(heard, ["next 3"], "the stream should not hear the view close");
});

Deno.test("done on a preprocessed sender ends only the view", () => {
	// Given: a channel and a derived sender over it
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOn(receiver);
	const view = preprocess(sender, (n: number) => n);

	// When: the view finishes, then sends and finishes again
	const done = view.done();
	const late = view.send(1);
	const again = view.done();

	// Then: only the view ended, with Done
	assertEquals(isOk(done), true, "the view's first done should be Ok");

	assertEquals(
		unwrapErr(late),
		Done(),
		"a send after done should be Err(Done)",
	);

	assertEquals(unwrapErr(again), Done(), "a second done should be Err(Done)");

	assertEquals(isOk(sender.send(2)), true, "the inner sender should go on");

	assertEquals(heard, ["next 2"], "the stream should not hear the view's done");
});

Deno.test("a preprocessed sender passes the inner refusal on, and keeps it", () => {
	// Given: a derived sender over a channel whose receiver closed
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const view = preprocess(sender, (n: number) => n);
	close(receiver);

	// When: the view sends, then finishes
	const refused = view.send(1);
	const done = view.done();

	// Then: both are refused with how the stream ended
	assertEquals(
		unwrapErr(refused),
		Closed({ by: "receiver" }),
		"the send should be refused as the inner sender was",
	);

	assertEquals(
		unwrapErr(done),
		Closed({ by: "receiver" }),
		"done should be refused with the ending the view heard",
	);
});

Deno.test("a throwing f is reported once and closes only the view", () => {
	/** What f throws. */
	const BOOM = new Error("boom");

	/** The value f throws on. */
	const THROWS_ON = 2;

	// Given: a derived sender whose f throws on THROWS_ON
	const { panics, reported } = countingRuntime();
	const { sender, receiver } = channel<number>({ panics });
	const heard = heardOn(receiver);
	const view = preprocess(sender, (n: number) => {
		if (n === THROWS_ON) throw BOOM;
		return n;
	});

	// When: it sends 1, then THROWS_ON, then 3
	const first = view.send(1);
	const threw = view.send(THROWS_ON);
	const late = view.send(3);

	// Then: the throw was reported once, and the view closed itself
	assertEquals(isOk(first), true, "a send before the throw should be Ok");

	assertEquals(reported.length, 1, "the throw should be reported once");

	assertEquals(
		unwrapErr(threw),
		Closed({ by: "sender" }),
		"the throwing send should be refused as closed by the sender",
	);

	assertEquals(
		unwrapErr(late),
		Closed({ by: "sender" }),
		"a later send should be refused as closed by the sender",
	);

	assertEquals(
		view.lifetime().ended.poll().isReady(),
		true,
		"the view's lifetime should have ended",
	);

	assertEquals(isOk(sender.send(4)), true, "the inner sender should go on");

	assertEquals(heard, ["next 1", "next 4"], "the stream should be untouched");
});

Deno.test("preprocess keeps a promise f returns as a value", async () => {
	/** The value inside the promise. */
	const VALUE = 7;

	// Given: a channel of promises, and a sender that wraps numbers in them
	const { sender, receiver } = channel<Promise<number>>({
		panics: definePanicRuntime(),
	});
	const promises: Promise<number>[] = [];
	subscribe(receiver, (signal) => {
		match(signal)({ Next: (p) => void promises.push(p), Ended: () => {} });
	});
	const view = preprocess(sender, (n: number) => Promise.resolve(n));

	// When: a number is sent
	const sent = view.send(VALUE);

	// Then: the promise itself reached the stream
	assertEquals(isOk(sent), true, "the send should be Ok");

	assertEquals(
		await Promise.all(promises),
		[VALUE],
		"the stream should hear the promise f returned",
	);
});

Deno.test("a live derived sender's audience counts the inner sender's", () => {
	// Given: a channel, a derived sender over it, and the view's presence
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const view = preprocess(sender, (n: number) => n);
	const events = presenceLog(view);

	// When: the receiver gains two subscribers, and one leaves
	subscribe(receiver, () => {});
	subscribe(receiver, () => {}).close();

	// Then: the view counts what the inner sender counts, and hears each change
	assertEquals(
		audience(view).observers(),
		audience(sender).observers(),
		"the view should count what the inner sender counts",
	);

	assertEquals(
		events,
		["-0", "+1", "+2", "-1"],
		"the view's presence should hear the inner sender's changes",
	);
});

Deno.test("a closed derived sender counts nobody, and its presence ends", () => {
	// Given: a channel with a subscriber, a derived sender over it, and the
	// view's presence
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	subscribe(receiver, () => {});
	const view = preprocess(sender, (n: number) => n);
	const before = audience(view).observers();
	const events = presenceLog(view);

	// When: the view closes, and its presence is asked for again
	view.close();
	const late = presenceLog(view);

	// Then: it counted the subscriber while live and nobody since; its
	// presence fell to 0 and ended, as a closed receiver's does
	assertEquals(before, 1, "a live view should count the subscriber");

	assertEquals(audience(view).observers(), 0, "a closed view counts nobody");

	assertEquals(
		events,
		["+1", "-0", "done"],
		"presence should hear a last Left down to 0, then Done",
	);

	assertEquals(late, ["done"], "a later presence stream should only end");

	assertEquals(
		audience(sender).observers(),
		1,
		"the inner sender should go on counting its subscriber",
	);
});

Deno.test("a producer pacing on a derived sender's presence stops once the view is done", () => {
	// Given: a channel with a subscriber, a filtered view over it, and a
	// producer that sends only while the view's presence says someone listens
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	subscribe(receiver, () => {});
	const evens = filter(sender, (n) => n % 2 === 0);
	let listened = false;
	subscribe(audience(evens).presence(), (signal) => {
		listened = isNext(signal) && isJoined(unwrap(signal));
	});
	const listenedWhileLive = listened;

	// When: the view finishes
	evens.done();

	// Then: the producer heard someone while live, and nobody since
	assertEquals(listenedWhileLive, true, "a live view should have a listener");

	assertEquals(
		listened,
		false,
		"a finished view should not look listened to, though the stream is",
	);
});

Deno.test("filter sends the values it keeps, and takes the ones it drops", () => {
	// Given: a channel and a sender of its even values
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOn(receiver);
	const evens = filter(sender, (n) => n % 2 === 0);

	// When: it sends 1 and 2
	const dropped = evens.send(1);
	const kept = evens.send(2);

	// Then: both are Ok, and only 2 reached the stream
	assertEquals(isOk(dropped), true, "a dropped value should still be Ok");

	assertEquals(isOk(kept), true, "a kept value should be Ok");

	assertEquals(heard, ["next 2"], "the stream should hear only kept values");
});

Deno.test("closing a filtered sender ends only the view", () => {
	// Given: a channel and a filtered sender over it
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOn(receiver);
	const view = filter(sender, () => true);

	// When: the view closes, then both send
	view.close();
	const refused = view.send(1);
	sender.send(2);

	// Then: the view refuses, and the stream goes on
	assertEquals(
		unwrapErr(refused),
		Closed({ by: "sender" }),
		"a send after the view closed should be Err(Closed({ by: sender }))",
	);

	assertEquals(heard, ["next 2"], "the stream should not hear the view close");
});

Deno.test("a filtered sender refuses with the inner ending once the stream ended", () => {
	// Given: a filtered sender over a channel that finished
	const { sender } = channel<number>({ panics: definePanicRuntime() });
	const view = filter(sender, () => true);
	sender.done();

	// When: the view sends
	const refused = view.send(1);

	// Then: it is refused with Done
	assertEquals(unwrapErr(refused), Done(), "the send should be Err(Done)");
});

Deno.test("a throwing predicate is reported once and closes only the view", () => {
	// Given: a filtered sender whose predicate throws
	const { panics, reported } = countingRuntime();
	const { sender, receiver } = channel<number>({ panics });
	const heard = heardOn(receiver);
	const view = filter(sender, () => {
		throw new Error("boom");
	});

	// When: it sends
	const refused = view.send(1);

	// Then: the throw was reported once, and the view closed itself
	assertEquals(reported.length, 1, "the throw should be reported once");

	assertEquals(
		unwrapErr(refused),
		Closed({ by: "sender" }),
		"the send should be refused as closed by the sender",
	);

	assertEquals(isOk(sender.send(2)), true, "the inner sender should go on");

	assertEquals(heard, ["next 2"], "the stream should be untouched");
});

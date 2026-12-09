/**
 * Who's listening: `audience(view)`, on a receiver, a sender and an
 * operator's sink, built once per view: its `observers()`, the count now,
 * and its `presence()`, a stream of `Joined({ count })` and
 * `Left({ count })`, the current count first; and `closeWhenUnobserved`,
 * opt-in refcounting built on it.
 */

import { match, unionKinds } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";
import type { Ending } from "@/src/ending/mini/core.ts";
import { isDone } from "@/src/ending/mini/predicates.ts";
import { count, isJoined, type Presence } from "@/src/presence/mini/mod.ts";
import { type Audience, Sender } from "@/src/sender/mini/sender.ts";
import { isNext } from "@/src/signal/mini/predicates.ts";
import { unwrap } from "@/src/signal/mini/unwrap.ts";
import { audience, closeWhenUnobserved } from "./audience.ts";
import { channel } from "./channel.ts";
import { close, lifetime, type Receiver, subscribe, values } from "./core.ts";
import { merge } from "./merge.ts";
import { operator } from "./operator.ts";
import { map } from "./transform.ts";

/**
 * Subscribes to a receiver's presence, recording each event as `+count`
 * (joined) or `-count` (left), and its end as `done` or `closed`.
 */
function presenceLog<T, R>(receiver: Receiver<T, R>): string[] {
	return eventLog(audience(receiver).presence());
}

/** Records a presence stream's events as `presenceLog` does. */
function eventLog(stream: Receiver<Presence, Ending>): string[] {
	const log: string[] = [];
	subscribe(stream, (signal) => {
		log.push(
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
	return log;
}

/** A runtime whose hook stays quiet, for observers that throw on purpose. */
function quietRuntime(): PanicRuntime {
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	return panics;
}

/** An operator that passes every signal through. */
function passThrough<T>(source: Receiver<T>): Receiver<T> {
	return operator({
		source,
		start: (sink) => {
			return {
				observer: (signal) => {
					match(signal)({ Next: sink.send, Ended: sink.forward });
				},
			};
		},
	});
}

Deno.test("presence hears each subscription join and leave, with the count it leaves", () => {
	// Given: a receiver whose presence is heard
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const log = presenceLog(receiver);

	// When: two subscribe, then both close
	const first = subscribe(receiver, () => {});
	const second = subscribe(receiver, () => {});
	first.close();
	second.close();

	// Then: it heard the current count, then each join and leave
	assertEquals(
		log,
		["-0", "+1", "+2", "-1", "-0"],
		"presence should hear nobody, two joins, then two leaves down to 0",
	);
});

Deno.test("a presence subscriber hears the current count first", () => {
	// Given: a receiver with two subscribers already
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	subscribe(receiver, () => {});
	subscribe(receiver, () => {});

	// When: its presence is subscribed to
	const log = presenceLog(receiver);

	// Then: the first thing it hears is where the count stands
	assertEquals(
		log,
		["+2"],
		"a late presence subscriber should hear the current count as Joined",
	);
});

Deno.test("a merge is one reader of each arm, its first included", () => {
	// Given: two channels
	const panics = definePanicRuntime();
	const first = channel<number>({ panics });
	const second = channel<number>({ panics });

	// When: they are merged
	const merged = merge(first.receiver, [second.receiver]);
	const counts = [
		audience(first.receiver).observers(),
		audience(second.receiver).observers(),
	];
	close(merged);

	// Then: each arm counted the merge once, and none once it closed
	assertEquals(counts, [1, 1], "a merge should count once on each arm");

	assertEquals(
		[
			audience(first.receiver).observers(),
			audience(second.receiver).observers(),
		],
		[0, 0],
		"a closed merge should leave every arm",
	);
});

Deno.test("values is one reader of its receiver", async () => {
	// Given: a channel
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});

	// When: its values are read
	const reading = values(receiver);
	const readers = audience(receiver).observers();
	sender.done();
	await reading.next();

	// Then: the loop counted once, and left when the stream ended
	assertEquals(readers, 1, "values should count as one reader");

	assertEquals(
		audience(receiver).observers(),
		0,
		"values should leave at the end",
	);
});

Deno.test("an audience's observers counts the subscriptions and operators attached now", () => {
	// Given: a receiver
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const before = audience(receiver).observers();

	// When: a subscription and an operator attach, then the operator's output closes
	subscribe(receiver, () => {});
	const doubled = map(receiver, (n) => n * 2);
	const attached = audience(receiver).observers();
	close(doubled);

	// Then: it counted both, and the operator left with its output
	assertEquals(
		[before, attached, audience(receiver).observers()],
		[0, 2, 1],
		"the audience should count each attached observer, and drop a closed operator",
	);
});

Deno.test("an operator attaches as it is applied and leaves when its output closes", () => {
	// Given: a receiver whose presence is heard
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const log = presenceLog(receiver);

	// When: an operator is applied, its output subscribed and unsubscribed, then closed
	const output = passThrough(receiver);
	subscribe(output, () => {}).close();
	close(output);

	// Then: the source heard the operator join and leave, and nothing of
	// the output's own subscriber
	assertEquals(
		log,
		["-0", "+1", "-0"],
		"only the operator, not its subscriber, should count on the source",
	);
});

Deno.test("an observer that throws leaves, once the delivery has finished", () => {
	// Given: a quiet runtime, a receiver with an observer that throws and
	// one that logs, and its presence heard into the same log
	const { sender, receiver } = channel<number>({ panics: quietRuntime() });
	const log = presenceLog(receiver);
	subscribe(receiver, () => {
		throw new Error("observer down");
	});
	subscribe(receiver, (signal) => {
		match(signal)({
			Next: (value) => void log.push(`value ${value}`),
			Ended: () => undefined,
		});
	});

	// When: a value is sent
	sender.send(1);

	// Then: the other observer heard the value before presence heard the leave
	assertEquals(
		log,
		["-0", "+1", "+2", "value 1", "-1"],
		"a throwing observer should leave after the delivery it threw in",
	);
});

Deno.test("when the stream ends, presence hears every leave down to 0, then ends with Done", () => {
	// Given: a receiver with a subscriber and an operator, its presence heard
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	subscribe(receiver, () => {});
	passThrough(receiver);
	const log = presenceLog(receiver);

	// When: the stream ends
	sender.done();

	// Then: each observer left, then the presence stream ended
	assertEquals(
		log,
		["+2", "-1", "-0", "done"],
		"presence should hear the leaves down to 0, then Done",
	);
});

Deno.test("on a node that already ended, presence has ended too", () => {
	// Given: a stream that already ended
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	sender.done();

	// When: its presence is subscribed to, and a late subscriber hears the end
	const log = presenceLog(receiver);
	subscribe(receiver, () => {});

	// Then: presence heard only its end; the late subscriber held no place
	assertEquals(log, ["done"], "an ended node's presence should only end");

	assertEquals(
		audience(receiver).observers(),
		0,
		"a late subscriber should hold no place",
	);
});

Deno.test("closing a presence receiver stops only that one, and leaves the node alone", () => {
	// Given: two presence streams of one receiver
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const kept = presenceLog(receiver);
	const closed = audience(receiver).presence();
	const closedLog: string[] = [];
	subscribe(closed, (signal) => {
		closedLog.push(match(signal)({ Next: () => "event", Ended: () => "end" }));
	});

	// When: one is closed, and a subscriber joins
	close(closed);
	subscribe(receiver, () => {});

	// Then: the closed one heard its close and nothing after; the other
	// heard the join, and the node still takes values
	assertEquals(
		closedLog,
		["event", "end"],
		"a closed presence stream should hear nothing after its close",
	);

	assertEquals(kept, ["-0", "+1"], "the other presence stream should go on");

	assertEquals(
		sender.send(1),
		Ok(undefined),
		"closing a presence stream should leave the node taking values",
	);
});

Deno.test("a presence receiver has a presence of its own", () => {
	// Given: a receiver's presence stream
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const watched = audience(receiver).presence();

	// When: its own presence is heard, and someone subscribes to it
	const log = presenceLog(watched);
	subscribe(watched, () => {});

	// Then: it counted its own subscribers
	assertEquals(
		log,
		["-0", "+1"],
		"a presence stream's presence should count its own subscribers",
	);
});

Deno.test("a sender's presence is its node's", () => {
	// Given: a channel, and its sender's presence heard
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const log: number[] = [];
	subscribe(audience(sender).presence(), (signal) => {
		match(signal)({
			Next: (event) => void log.push(count(event)),
			Ended: () => undefined,
		});
	});

	// When: a subscriber joins
	subscribe(receiver, () => {});

	// Then: the sender heard it, and counts it
	assertEquals(log, [0, 1], "the sender should hear the receiver's joins");

	assertEquals(
		audience(sender).observers(),
		1,
		"the sender should count the subscriber",
	);
});

Deno.test("a sender over your own deliver forwards its audience, and its presence ends with it", () => {
	// Given: a channel with one subscriber, and a sender of words over your
	// own deliver, which sends their lengths into it and counts its audience
	const panics = definePanicRuntime();
	const inner = channel<number>({ panics });
	subscribe(inner.receiver, () => {});
	const words = new Sender<string>({
		deliver: (signal) => {
			if (isNext(signal)) return inner.sender.send(unwrap(signal).length);
			return inner.sender.done();
		},
		audience: audience(inner.sender),
		panics,
	});
	const log = eventLog(audience(words).presence());

	// When: the channel's stream ends
	inner.sender.close();

	// Then: the sender heard its audience's count down to 0, then the end
	assertEquals(
		log,
		["+1", "-0", "done"],
		"a self-built sender should hear its audience's presence, end included",
	);

	assertEquals(
		audience(words).observers(),
		0,
		"it should count what its audience does",
	);
});

Deno.test("a sender built in an operator forwards its sink's audience", () => {
	// Given: an operator that hands its values to a sender over its sink,
	// counting the sink's audience
	const panics = definePanicRuntime();
	const { sender, receiver } = channel<number>({ panics });
	const counts: number[] = [];
	const output = operator({
		source: receiver,
		start: (sink) => {
			const forward = new Sender<number>({
				deliver: (signal) => {
					match(signal)({ Next: sink.send, Ended: sink.forward });
					return Ok(undefined);
				},
				audience: audience(sink),
				panics,
			});
			return {
				observer: (signal) => {
					match(signal)({
						Next: (n) => {
							counts.push(audience(forward).observers());
							forward.send(n);
						},
						Ended: sink.forward,
					});
				},
			};
		},
	});

	// When: two subscribe to the output, then a value is sent
	subscribe(output, () => {});
	subscribe(output, () => {});
	sender.send(1);

	// Then: the sender counted the output's subscribers
	assertEquals(counts, [2], "the sender should count its sink's audience");
});

Deno.test("an operator's sink counts and hears who's listening to its output", () => {
	// Given: an operator recording its sink's presence, and its count on each value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const log: string[] = [];
	const output = operator({
		source: receiver,
		start: (sink) => {
			subscribe(audience(sink).presence(), (signal) => {
				match(signal)({
					Next: (event) => void log.push(`count ${count(event)}`),
					Ended: () => void log.push("ended"),
				});
			});
			return {
				observer: (signal) => {
					match(signal)({
						Next: () =>
							void log.push(`observers ${audience(sink).observers()}`),
						Ended: sink.forward,
					});
				},
			};
		},
	});

	// When: a subscriber joins, a value is sent, and the output closes
	subscribe(output, () => {});
	sender.send(1);
	close(output);

	// Then: the sink heard its output's count, and counted it
	assertEquals(
		log,
		["count 0", "count 1", "observers 1", "count 0", "ended"],
		"the sink should hear and count who's listening to the output",
	);
});

Deno.test("closeWhenUnobserved stays open with nobody yet, and closes at 1 to 0", () => {
	// Given: a view that closes when unobserved, and its subscribers' ends
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const shared = closeWhenUnobserved(receiver);
	const openAtCreation = unionKinds(lifetime(shared).phase());

	// When: two subscribe, then both close
	const first = subscribe(shared, () => {});
	const second = subscribe(shared, () => {});
	first.close();
	const openWithOne = unionKinds(lifetime(shared).phase());
	second.close();

	// Then: it was open with nobody yet and with one left, closed at 0, and
	// let go of its source, which still takes values
	assertEquals(
		[openAtCreation, openWithOne, unionKinds(lifetime(shared).phase())],
		["Alive", "Alive", "Ended"],
		"the view should close only when its count drops from 1 to 0",
	);

	assertEquals(
		audience(receiver).observers(),
		0,
		"the closed view should leave its source",
	);

	assertEquals(
		sender.send(1),
		Ok(undefined),
		"closing the view should leave the source taking values",
	);
});

Deno.test("closeWhenUnobserved passes values and the end through, and counts operators", () => {
	// Given: a view that closes when unobserved, read through an operator
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const shared = closeWhenUnobserved(receiver);
	const doubled = map(shared, (n) => n * 2);
	const heard: string[] = [];
	subscribe(doubled, (signal) => {
		heard.push(match(signal)({ Next: (n) => `${n}`, Ended: () => "ended" }));
	});

	// When: a value is sent, then the operator's output closes
	sender.send(1);
	close(doubled);

	// Then: the value came through, and the view closed when the operator left
	assertEquals(heard, ["2", "ended"], "values should pass through the view");

	assertEquals(
		unionKinds(lifetime(shared).phase()),
		"Ended",
		"the view should close when its only operator leaves",
	);
});

Deno.test("closeWhenUnobserved stays open when its last subscriber is swapped in one delivery", () => {
	/** The value on which the first subscriber hands over to the second. */
	const SWAP_ON = 1;

	/** The value sent once the swap is done. */
	const AFTER_SWAP = 2;

	// Given: a view whose only subscriber, on SWAP_ON, closes itself and
	// subscribes another, whose values are recorded
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const shared = closeWhenUnobserved(receiver);
	const heard: string[] = [];
	subscribe(shared, (signal, subscription) => {
		if (!isNext(signal) || unwrap(signal) !== SWAP_ON) return;
		subscription.close();
		subscribe(shared, (next) => {
			heard.push(match(next)({ Next: (n) => `${n}`, Ended: () => "ended" }));
		});
	});

	// When: the swap happens, then another value is sent
	sender.send(SWAP_ON);
	sender.send(AFTER_SWAP);

	// Then: the view stayed open, and the new subscriber heard the next value
	assertEquals(
		unionKinds(lifetime(shared).phase()),
		"Alive",
		"a Left({ count: 0 }) made stale by a join should not close the view",
	);

	assertEquals(
		audience(shared).observers(),
		1,
		"the new subscriber should still be attached",
	);

	assertEquals(
		heard,
		[`${AFTER_SWAP}`],
		"the new subscriber should hear the value sent after the swap",
	);
});

Deno.test("audience reads a receiver, a sender and a sink, each built once", () => {
	// Given: a channel, and an operator recording its sink's audience twice
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const sinkAudiences: Audience[] = [];
	const output = operator({
		source: receiver,
		start: (sink) => {
			sinkAudiences.push(audience(sink), audience(sink));
			return {
				observer: (signal) => {
					match(signal)({ Next: sink.send, Ended: sink.forward });
				},
			};
		},
	});

	// When: someone subscribes to the output, and each view's audience is read
	subscribe(output, () => {});
	const counts = [
		audience(receiver).observers(),
		audience(sender).observers(),
		sinkAudiences[0]?.observers(),
	];

	// Then: the receiver and sender count the operator, the sink its
	// subscriber, and each view hands out one audience
	assertEquals(
		counts,
		[1, 1, 1],
		"each view's audience should count its own node",
	);

	assertStrictEquals(
		audience(receiver),
		audience(receiver),
		"a receiver should hand out the same audience on every call",
	);

	assertStrictEquals(
		audience(sender),
		audience(sender),
		"a sender should hand out the same audience on every call",
	);

	assertStrictEquals(
		sinkAudiences[0],
		sinkAudiences[1],
		"a sink should hand out the same audience on every call",
	);
});

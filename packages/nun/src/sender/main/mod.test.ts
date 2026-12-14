/**
 * The Sender: a view that sends, finishes and closes, and hands back main
 * Results whose refusal is how the stream already ended, a main `Ending`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, Result } from "@sekhmet/enum/result";
import { Lifetime } from "@sekhmet/lifetime";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { channel } from "@/src/channel/channel.ts";
import { Closed, Done, Ending } from "@/src/ending/main/mod.ts";
import { Joined, Left, Presence } from "@/src/presence/main/mod.ts";
import * as miniReceiver from "@/src/receiver/mini/mod.ts";
import { Signal } from "@/src/signal/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { Sender } from "./mod.ts";

/** Describes a signal: its value, or how the stream ended. */
function describe(signal: Signal<number, Ending>): string {
	return core.match(signal)({
		Next: (value) => `next ${value}`,
		Ended: (outcome) => {
			if (outcome.isPanicked()) return "panicked";
			return core.match(outcome.unwrap())({
				Done: () => "done",
				Closed: ({ by }) => `closed by ${by}`,
			});
		},
	});
}

/** A channel of numbers with one subscriber recording what it hears. */
function heardChannel(): {
	readonly sender: Sender<number>;
	readonly receiver: ReturnType<typeof channel<number>>["receiver"];
	readonly heard: string[];
} {
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard: string[] = [];
	receiver.subscribe((signal) => void heard.push(describe(signal)));
	return { sender, receiver, heard };
}

Deno.test("send and done return main Results; after done a send is refused with Done", () => {
	// Given: a channel with a subscriber
	const { sender, heard } = heardChannel();

	// When: it sends, finishes, then sends and finishes again
	const sent = sender.send(1);
	const done = sender.done();
	const late = sender.send(2);
	const again = sender.done();

	// Then: both late deliveries are refused with how the stream ended: Done
	assertInstanceOf(sent, Result, "a delivery should hand back a main Result");

	assertEquals(sent.isOk(), true, "a send before the end should be Ok");

	assertEquals(done.isOk(), true, "done should be delivered");

	assertEquals(
		late.unwrapErr(),
		Done(),
		"a send after done should be Err(Done)",
	);

	assertEquals(
		again.unwrapErr(),
		Done(),
		"done after done should be Err(Done)",
	);

	assertInstanceOf(
		late.unwrapErr(),
		Ending,
		"the refusal should be a main Ending",
	);

	assertEquals(heard, ["next 1", "done"], "the subscriber should hear both");
});

Deno.test("once the sender closes, a send is refused as closed by the sender", () => {
	// Given: a channel with a subscriber
	const { sender, heard } = heardChannel();

	// When: the sender closes, then sends
	sender.close();
	const refused = sender.send(1);

	// Then: the refusal is the same Ending the subscriber heard
	assertEquals(
		refused.unwrapErr(),
		Closed({ by: "sender" }),
		"a send after the sender closed should be Err(Closed({ by: sender }))",
	);

	assertInstanceOf(
		refused.unwrapErr(),
		Ending,
		"the refusal should be a main Ending",
	);

	assertEquals(heard, ["closed by sender"], "the subscriber hears the close");
});

Deno.test("once the receiver closes, a send is refused as closed by the receiver", () => {
	// Given: a channel with a subscriber
	const { sender, receiver, heard } = heardChannel();

	// When: the receiver closes, then the producer sends
	receiver.close();
	const refused = sender.send(1);

	// Then: the refusal says the receiver closed, so the producer can stop
	assertEquals(
		refused.unwrapErr(),
		Closed({ by: "receiver" }),
		"a send after the receiver closed should be Err(Closed({ by: receiver }))",
	);

	assertInstanceOf(
		refused.unwrapErr(),
		Ending,
		"the refusal should be a main Ending",
	);

	assertEquals(heard, ["closed by receiver"], "the subscriber hears the close");
});

Deno.test("a stream that can fail sends Results; the sender has no fail", () => {
	/** The producer's error. */
	const ERROR = "offline";

	// Given: a channel of Results
	const { sender, receiver } = channel<Result<number, string>>({
		panics: definePanicRuntime(),
	});
	const errors: string[] = [];
	receiver.subscribe((signal) => {
		signal.inspect((value) => {
			if (value.isErr()) errors.push(value.unwrapErr());
		});
	});

	// When: the producer sends a value, then an error as a value
	sender.send(Ok(1));
	sender.send(Err(ERROR));

	// Then: the subscriber heard the error as a value, and `fail` doesn't exist
	assertEquals(errors, [ERROR], "the subscriber should hear the error value");

	assertEquals("fail" in sender, false, "a sender should have no fail");
});

Deno.test("closing a sender ends the stream by sender once, and ends its lifetime", () => {
	// Given: a channel with a subscriber
	const { sender, heard } = heardChannel();

	// When: the sender is closed twice
	sender.close();
	sender.close();

	// Then: one close was heard, the lifetime ended, and sends are refused
	assertEquals(heard, ["closed by sender"], "one close should be heard");

	assertEquals(
		core.unionKinds(sender.lifetime().phase()),
		"Ended",
		"the sender's lifetime should end",
	);

	assertEquals(sender.send(1).isErr(), true, "a later send should be refused");
});

Deno.test("a sender adopted into a parent closes by sender, with no annotation", () => {
	// Given: a page lifetime that adopts the sender with any cause of its own
	const { sender, heard } = heardChannel();
	const page = new Lifetime<undefined, string>({
		value: undefined,
		panics: definePanicRuntime(),
	});
	page.adopt({ child: sender.lifetime(), fromParent: () => undefined });

	// When: the page ends
	page.end("navigated away");

	// Then: the stream ended by sender; the parent's cause can't forge `by`
	assertEquals(
		heard,
		["closed by sender"],
		"the sender should close by sender",
	);
});

Deno.test("using closes a sender at the end of its scope", () => {
	// Given: a channel whose sender is bound with using
	const { sender, heard } = heardChannel();

	// When: the scope ends
	{
		using scoped = sender;
		scoped.send(1);
	}

	// Then: the subscriber heard the value, then the close
	assertEquals(
		heard,
		["next 1", "closed by sender"],
		"the subscriber should hear the value, then the close",
	);
});

Deno.test("a sender over your own sink delivers main signals to it, ending with a main Ending", () => {
	// Given: a sender over a sink that records what it is given, counting a
	// channel's audience
	const panics = definePanicRuntime();
	const counted = channel<string>({ panics });
	const sunk: Signal<string>[] = [];
	const sender = new Sender<string>({
		deliver: (signal) => {
			sunk.push(signal);
			return Ok(undefined);
		},
		audience: counted.receiver.meta.audience(),
		panics,
	});

	// When: it sends and closes
	sender.send("a");
	sender.close();

	// Then: the sink got both signals, main throughout
	assertEquals(
		sunk.map((signal) => core.unionKinds(signal)),
		["Next", "Ended"],
		"the sink should get both signals",
	);

	assertEquals(
		sunk.every((signal) => signal instanceof Signal),
		true,
		"the sink should hear main signals",
	);

	assertInstanceOf(
		sunk[1]?.unwrapEnded().unwrap(),
		Ending,
		"the close should end with a main Ending",
	);
});

Deno.test("a main sender is a mini one", () => {
	// Given: a main channel's sender
	const { sender } = channel<string>({ panics: definePanicRuntime() });

	// When: it is read as a mini sender
	const asMini: mini.Sender<string> = sender;

	// Then: it is one, and its sends still return main Results
	assertInstanceOf(asMini, mini.Sender, "a main sender should be mini");

	assertInstanceOf(
		asMini.send("a"),
		Result,
		"a main sender read as mini should still return main Results",
	);
});

Deno.test("a Sender is contravariant in its value type", () => {
	// Given: a sender of strings
	const { sender } = channel<string>({ panics: definePanicRuntime() });

	// When: it is narrowed to a sender of "a", and a narrow one widened (never run)
	const narrow: Sender<"a"> = sender;
	const misuse = (): void => {
		// @ts-expect-error: widening a sender's value type is rejected
		const _wide: Sender<string | number> = sender;
	};

	// Then: the narrowed sender still sends
	assertEquals(
		narrow.send("a").isOk(),
		true,
		"the narrowed sender should send",
	);

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

/** A quiet main runtime that counts the panics it reports. */
function countingRuntime(): {
	readonly panics: ReturnType<typeof definePanicRuntime>;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook((report) => void reported.push(report));
	return { panics, reported };
}

Deno.test("preprocess hands out a main sender of the new type, which ends only itself", () => {
	/** The word sent through the derived sender. */
	const WORD = "hello";

	// Given: a channel of numbers, and a main sender of words over it
	const { sender, heard } = heardChannel();
	const words = sender.preprocess((word: string) => word.length);

	// When: it sends a word, closes, then sends again
	const sent = words.send(WORD);
	words.close();
	const refused = words.send(WORD);

	// Then: the length was sent, the close ended only the view, and the
	// refusal is a main Ending
	assertInstanceOf(words, Sender, "preprocess should hand out a main Sender");

	assertInstanceOf(sent, Result, "its send should return a main Result");

	assertEquals(
		refused.unwrapErr(),
		Closed({ by: "sender" }),
		"a send after the view closed should be Err(Closed({ by: sender }))",
	);

	assertInstanceOf(
		refused.unwrapErr(),
		Ending,
		"the refusal should be a main Ending",
	);

	assertEquals(sender.send(1).isOk(), true, "the inner sender should go on");

	assertEquals(
		heard,
		[`next ${WORD.length}`, "next 1"],
		"the stream should not hear the view close",
	);
});

Deno.test("a preprocessed main sender passes the inner main refusal on", () => {
	// Given: a derived sender over a channel that finished
	const { sender } = heardChannel();
	const view = sender.preprocess((n: number) => n);
	sender.done();

	// When: the view sends
	const refused = view.send(1);

	// Then: it is refused with the inner main Done
	assertEquals(refused.unwrapErr(), Done(), "the send should be Err(Done)");

	assertInstanceOf(
		refused.unwrapErr(),
		Ending,
		"the refusal should be a main Ending",
	);
});

Deno.test("a throwing f in a main preprocess is reported once and closes only the view", () => {
	// Given: a derived sender whose f throws
	const { panics, reported } = countingRuntime();
	const { sender, receiver } = channel<number>({ panics });
	const heard: string[] = [];
	receiver.subscribe((signal) => void heard.push(describe(signal)));
	const view = sender.preprocess((_: number): number => {
		throw new Error("boom");
	});

	// When: it sends twice
	const threw = view.send(1);
	const late = view.send(1);

	// Then: one report, both refused as closed by the sender, stream untouched
	assertEquals(reported.length, 1, "the throw should be reported once");

	assertEquals(
		threw.unwrapErr(),
		Closed({ by: "sender" }),
		"the throwing send should be refused as closed by the sender",
	);

	assertEquals(
		late.unwrapErr(),
		Closed({ by: "sender" }),
		"a later send should be refused as closed by the sender",
	);

	assertEquals(heard, [], "the stream should hear nothing");
});

Deno.test("a main filter takes the values it drops, and its audience counts the inner one's", () => {
	// Given: a channel and a main sender of its even values
	const { sender, heard } = heardChannel();
	const evens = sender.filter((n) => n % 2 === 0);

	// When: it sends 1 and 2
	const dropped = evens.send(1);
	const kept = evens.send(2);

	// Then: both are Ok, only 2 was heard, and it counts what the inner counts
	assertEquals(dropped.isOk(), true, "a dropped value should still be Ok");

	assertEquals(kept.isOk(), true, "a kept value should be Ok");

	assertEquals(heard, ["next 2"], "the stream should hear only kept values");

	assertEquals(
		evens.meta.audience().observers(),
		sender.meta.audience().observers(),
		"the live view should count what the inner sender counts",
	);
});

Deno.test("a closed main view counts nobody, and its presence ends with main Presences", () => {
	// Given: a channel with a subscriber, a main view over it, and the
	// view's presence
	const { sender } = heardChannel();
	const view = sender.preprocess((word: string) => word.length);
	const events: Presence[] = [];
	const ends: string[] = [];
	view.meta
		.audience()
		.presence()
		.subscribe((signal) => {
			if (signal.isNext()) events.push(signal.unwrap());
			else ends.push("ended");
		});
	// {}

	// When: the view closes
	view.close();

	// Then: it counts nobody, and its presence fell to 0 and ended
	assertEquals(
		view.meta.audience().observers(),
		0,
		"a closed view should count nobody",
	);

	assertEquals(
		events,
		[Joined({ count: 1 }), Left({ count: 0 })],
		"presence should hear a last main Left down to 0",
	);

	assertInstanceOf(events[1], Presence, "it should be a main Presence");

	assertEquals(ends, ["ended"], "presence should end after the last Left");
});

Deno.test("a main fan-out drops refusing targets and ends with the last one's main Ending", () => {
	// Given: a fan-out to two channels
	const log = heardChannel();
	const metrics = heardChannel();
	const both = log.sender.fanOut([metrics.sender]);

	// When: the metrics receiver closes, then the log finishes, around sends
	metrics.receiver.close();
	const first = both.send(1);
	log.sender.done();
	const last = both.send(2);

	// Then: the first send was Ok, the last refused with the log's main Done
	assertEquals(first.isOk(), true, "a send one target took should be Ok");

	assertEquals(last.unwrapErr(), Done(), "the last refusal should be Done");

	assertInstanceOf(last.unwrapErr(), Ending, "it should be a main Ending");

	assertEquals(log.heard, ["next 1", "done"], "the log should hear its own");
});

Deno.test("a main fan-out's audience sums its targets', with main Presences", () => {
	// Given: a fan-out to two channels, one with a subscriber
	const log = heardChannel();
	const metrics = channel<number>({ panics: definePanicRuntime() });
	const both = log.sender.fanOut([metrics.sender]);
	const events: Presence[] = [];
	both.meta
		.audience()
		.presence()
		.subscribe((signal) => {
			signal.inspect((presence) => void events.push(presence));
		});
	// {}

	// When: the metrics channel gains a subscriber
	metrics.receiver.subscribe(() => {});

	// Then: it heard the summed count, as main Presences
	assertEquals(
		both.meta.audience().observers(),
		2,
		"observers should sum the targets' counts",
	);

	assertEquals(
		events,
		[Joined({ count: 1 }), Joined({ count: 2 })],
		"presence should hear the summed count as main Presences",
	);
});

Deno.test("a main fan-out's dropped target leaves its audience", () => {
	// Given: a fan-out to two channels with one subscriber each, its presence
	// heard
	const log = heardChannel();
	const metrics = heardChannel();
	const both = log.sender.fanOut([metrics.sender]);
	const events: Presence[] = [];
	both.meta
		.audience()
		.presence()
		.subscribe((signal) => {
			signal.inspect((presence) => void events.push(presence));
		});
	// {}

	// When: the metrics sender closes, and a send drops it
	metrics.sender.close();
	both.send(1);

	// Then: only the log's subscriber counts, and presence heard it leave
	assertEquals(
		both.meta.audience().observers(),
		1,
		"only the live target's subscriber should count",
	);

	assertEquals(
		events,
		[Joined({ count: 2 }), Left({ count: 1 })],
		"presence should hear the metrics subscriber leave the sum",
	);
});

Deno.test("filter and fanOut infer as mini's do, and stay contravariant", () => {
	// Given: a sender of strings and one of "a"
	const { sender } = channel<string>({ panics: definePanicRuntime() });
	const narrow: Sender<"a"> = sender;

	// When: they are fanned out and filtered, and a widening is tried (never run)
	const both = narrow.fanOut([sender]);
	const kept = sender.filter((value) => value.length > 0);
	const misuse = (): void => {
		// @ts-expect-error: a filtered sender of strings can't send numbers
		const _wide: Sender<string | number> = kept;
	};

	// Then: the fan-out takes "a", and the filter strings
	assertType<IsExact<typeof both, Sender<"a">>>(true);

	assertType<IsExact<typeof kept, Sender<string>>>(true);

	assertEquals(both.send("a").isOk(), true, "the fan-out should send");

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

Deno.test("a main fan-out to a mini sender hands back main values all the same", () => {
	// Given: a main fan-out whose second target is a mini sender, passed past the types, then done
	const log = heardChannel();
	const metrics = miniReceiver.channel<number>({
		panics: definePanicRuntime(),
	});
	const both: Sender<number> = Reflect.apply(log.sender.fanOut, log.sender, [
		[metrics.sender],
	]);
	log.sender.done();
	metrics.sender.done();

	// When: a send finds both targets ended
	const refused = both.send(1);

	// Then: the refusal is a main Result of a main Ending, converted from the mini target's
	assertInstanceOf(refused, Result, "it should be a main Result");

	assertInstanceOf(refused.unwrapErr(), Ending, "it should be a main Ending");

	assertEquals(refused.unwrapErr(), Done(), "the last refusal should be Done");
});

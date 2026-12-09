/**
 * The Sender: a view that sends, finishes and closes, and hands back main
 * Results whose refusal is how the stream already ended, a main `Ending`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, Result } from "@sekhmet/enum/result";
import { Lifetime } from "@sekhmet/lifetime";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { channel } from "@/src/channel/channel.ts";
import { Closed, Done, Ending } from "@/src/ending/main/mod.ts";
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

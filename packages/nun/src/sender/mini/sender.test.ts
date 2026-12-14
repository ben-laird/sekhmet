/**
 * The mini Sender: mini's channel hands it out, and it hands back mini
 * Results whose refusal is how the stream already ended, a mini `Ending`,
 * and delivers mini signals to a sink of your own.
 */

import { match, unionKinds } from "@sekhmet/enum/core/mini";
import * as options from "@sekhmet/enum/option/mini";
import * as main from "@sekhmet/enum/result";
import { isOk, Ok, unwrapErr } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import * as outcomes from "@sekhmet/panic/outcome/mini";
import { assertEquals } from "@std/assert";
import * as endings from "@/src/ending/main/mod.ts";
import { closed } from "@/src/ending/mini/accessors.ts";
import { Closed, type Closing, Done } from "@/src/ending/mini/core.ts";
import { audience } from "@/src/receiver/mini/audience.ts";
import { channel } from "@/src/receiver/mini/channel.ts";
import { close, subscribe } from "@/src/receiver/mini/core.ts";
import * as nun from "@/src/sender/main/mod.ts";
import * as signals from "@/src/signal/main/mod.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { isEnded } from "@/src/signal/mini/predicates.ts";
import { unwrapEnded } from "@/src/signal/mini/unwrap.ts";
import { Sender } from "./sender.ts";

/** Describes a signal: its value, or how the stream ended. */
function describe(signal: Signal<number>): string {
	return match(signal)({
		Next: (value) => `next ${value}`,
		Ended: () => "ended",
	});
}

Deno.test("mini's channel hands out a mini sender, whose sends return mini Results", () => {
	// Given: a mini channel with a subscriber
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard: string[] = [];
	subscribe(receiver, (signal) => void heard.push(describe(signal)));

	// When: it sends, finishes, then sends and finishes again
	const sent = sender.send(1);
	const done = sender.done();
	const late = sender.send(2);
	const again = sender.done();

	// Then: every result is mini, and both late deliveries are refused with
	// how the stream ended: a mini Done
	assertEquals(
		[sent, done, late, again].some((result) => result instanceof main.Result),
		false,
		"a mini sender should hand back mini Results",
	);

	assertEquals(sender instanceof nun.Sender, false, "it should be mini");

	assertEquals(isOk(sent), true, "a send before the end should be Ok");

	assertEquals(
		unwrapErr(late),
		Done(),
		"a send after done should be Err(Done)",
	);

	assertEquals(unwrapErr(again), Done(), "done after done should be Err(Done)");

	assertEquals(
		unwrapErr(late) instanceof endings.Ending,
		false,
		"the refusal should be a mini Ending",
	);

	assertEquals(heard, ["next 1", "ended"], "the subscriber should hear both");
});

Deno.test("a sender delivers its close before a cleanup deferred on its lifetime runs", () => {
	/** Who closed: the sender, though its cleanup closes the receiver. */
	const CLOSING: Closing = { by: "sender" };

	// Given: a sender whose lifetime defers closing its receiver
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const closings: Closing[] = [];
	subscribe(receiver, (signal) => {
		if (!isEnded(signal)) return;
		const end = unwrapEnded(signal);
		if (!outcomes.isOk(end)) return;
		const closing = closed(outcomes.unwrap(end));
		if (options.isSome(closing)) closings.push(options.unwrap(closing));
	});
	sender.lifetime().defer(() => void close(receiver));

	// When: the sender is closed
	sender.close();

	// Then: the subscriber heard the sender close
	assertEquals(
		closings,
		[CLOSING],
		"subscribers should hear the closer who closed, not the cleanup's",
	);
});

Deno.test("once a mini sender closes, a send is refused as closed by the sender", () => {
	// Given: a mini channel
	const { sender } = channel<number>({ panics: definePanicRuntime() });

	// When: the sender closes, then sends
	sender.close();
	const refused = sender.send(1);

	// Then: the refusal says the sender closed
	assertEquals(
		unwrapErr(refused),
		Closed({ by: "sender" }),
		"a send after the sender closed should be Err(Closed({ by: sender }))",
	);
});

Deno.test("once a mini receiver closes, a send is refused as closed by the receiver", () => {
	// Given: a mini channel
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});

	// When: the receiver closes, then the producer sends
	close(receiver);
	const refused = sender.send(1);

	// Then: the refusal says the receiver closed
	assertEquals(
		unwrapErr(refused),
		Closed({ by: "receiver" }),
		"a send after the receiver closed should be Err(Closed({ by: receiver }))",
	);
});

Deno.test("a mini sender over your own sink delivers mini signals to it", () => {
	// Given: a mini sender over a sink that records what it is given,
	// counting a channel's audience
	const panics = definePanicRuntime();
	const counted = channel<string>({ panics });
	const sunk: Signal<string>[] = [];
	const sender = new Sender<string>({
		deliver: (signal) => {
			sunk.push(signal);
			return Ok(undefined);
		},
		audience: audience(counted.sender),
		panics,
	});

	// When: it sends and closes
	sender.send("a");
	sender.close();

	// Then: the sink got both signals, mini throughout
	assertEquals(
		sunk.map((signal) => unionKinds(signal)),
		["Next", "Ended"],
		"the sink should get both signals",
	);

	assertEquals(
		sunk.some((signal) => signal instanceof signals.Signal),
		false,
		"the sink should hear mini signals",
	);
});

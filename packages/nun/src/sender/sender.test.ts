/**
 * The Sender: a view that delivers to its node and hands back main Results.
 * Variants are named through enum core's mini `unionKinds`, reached through a
 * namespace import, since the main values have no method for it.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Ok, Result } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { channel } from "@/src/channel/channel.ts";
import type { Signal } from "@/src/signal/main/mod.ts";
import { Sender } from "./sender.ts";

/** An observer that records the variant of each signal it hears. */
function heardOf<T>(): {
	readonly heard: string[];
	readonly observer: (signal: Signal<T>) => void;
} {
	const heard: string[] = [];
	return {
		heard,
		observer: (signal) => void heard.push(core.unionKinds(signal)),
	};
}

Deno.test("a sender's deliveries return main Results: Ok until the node closes", () => {
	// Given: a channel with a subscriber
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const { heard, observer } = heardOf<number>();
	receiver.subscribe(observer);

	// When: it sends, finishes, then sends again
	const sent = sender.send(1);
	const done = sender.done();
	const late = sender.send(2);

	// Then: the late send is refused with the terminal, as a main Result
	assertInstanceOf(sent, Result, "a delivery should hand back a main Result");

	assertEquals(sent.isOk(), true, "a send before the terminal should be Ok");

	assertEquals(done.isOk(), true, "the terminal should be delivered");

	assertEquals(
		core.unionKinds(late.unwrapErr()),
		"Done",
		"a late send should be refused with the terminal",
	);

	assertEquals(heard, ["Next", "Done"], "the subscriber should hear both");
});

Deno.test("fail ends the stream with the producer's error", () => {
	/** The producer's error. */
	const ERROR = "offline";

	// Given: a channel with a subscriber
	const { sender, receiver } = channel<number, string>({
		panics: definePanicRuntime(),
	});
	const errors: string[] = [];
	receiver.subscribe((signal) => {
		if (signal.isFailed()) errors.push(signal.unwrapFailed());
	});

	// When: the producer fails
	sender.fail(ERROR);

	// Then: the subscriber heard the failure
	assertEquals(errors, [ERROR], "the subscriber should hear the error");
});

Deno.test("closing a sender delivers Closed by sender once, and ends its lifetime", () => {
	// Given: a channel with a subscriber
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const { heard, observer } = heardOf<number>();
	receiver.subscribe(observer);

	// When: the sender is closed twice
	sender.close();
	sender.close();

	// Then: one Closed was heard, the lifetime ended, and sends are refused
	assertEquals(heard, ["Closed"], "one Closed should be heard");

	assertEquals(
		core.unionKinds(sender.lifetime().phase()),
		"Ended",
		"the sender's lifetime should end",
	);

	assertEquals(sender.send(1).isErr(), true, "a later send should be refused");
});

Deno.test("using closes a sender at the end of its scope", () => {
	// Given: a channel whose sender is bound with using
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const { heard, observer } = heardOf<number>();
	receiver.subscribe(observer);

	// When: the scope ends
	{
		using scoped = sender;
		scoped.send(1);
	}

	// Then: the subscriber heard the value, then Closed
	assertEquals(
		heard,
		["Next", "Closed"],
		"the subscriber should hear the value, then Closed",
	);
});

Deno.test("a sender over your own sink delivers to it", () => {
	// Given: a sender over a sink that records what it is given
	const sunk: string[] = [];
	const sender = new Sender<string>({
		deliver: (signal) => {
			sunk.push(core.unionKinds(signal));
			return Ok(undefined);
		},
		panics: definePanicRuntime(),
	});

	// When: it sends and closes
	sender.send("a");
	sender.close();

	// Then: the sink got both signals
	assertEquals(sunk, ["Next", "Closed"], "the sink should get both signals");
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

Deno.test("a Sender is contravariant in its error type", () => {
	/** The one error the narrowed sender may fail with. */
	const ERROR = "offline";

	// Given: a sender that may fail with any string
	const { sender } = channel<number, string>({ panics: definePanicRuntime() });

	// When: it is narrowed to one error, and widened (never run)
	const narrow: Sender<number, typeof ERROR> = sender;
	const misuse = (): void => {
		// @ts-expect-error: widening a sender's error type is rejected
		const _wide: Sender<number, string | number> = sender;
	};

	// Then: the narrowed sender still fails with its error
	assertEquals(
		narrow.fail(ERROR).isOk(),
		true,
		"the narrowed sender should fail with its error",
	);

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

import { unionKinds } from "@sekhmet/enum/core/mini";
import { Result } from "@sekhmet/enum/result";
import { Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { channel } from "@/src/receiver/mini/channel.ts";
import { subscribe } from "@/src/receiver/mini/core.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { Sender } from "./sender.ts";

function heardOf<T>(): {
	readonly heard: string[];
	readonly observer: (signal: Signal<T>) => void;
} {
	const heard: string[] = [];
	return {
		heard,
		observer: (signal) => void heard.push(unionKinds(signal)),
	};
}

Deno.test("a sender's deliveries return main Results: Ok until the node closes", () => {
	// Given: a channel with a subscriber
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const { heard, observer } = heardOf<number>();
	subscribe(receiver, observer);

	// When: it sends, finishes, then sends again
	const sent = sender.send(1);
	const done = sender.done();
	const late = sender.send(2);

	// Then: the late send is refused with the terminal, as a main Result
	assertInstanceOf(sent, Result);
	assertEquals(unionKinds(sent), "Ok");
	assertEquals(unionKinds(done), "Ok");
	assertEquals(unionKinds(late), "Err");
	assertEquals(unionKinds(late.unwrapErr()), "Done");
	assertEquals(heard, ["Next", "Done"]);
});

Deno.test("fail ends the stream with the producer's error", () => {
	// Given: a channel with a subscriber
	const { sender, receiver } = channel<number, string>({
		panics: definePanicRuntime(),
	});
	const errors: unknown[] = [];
	subscribe(receiver, (signal) => {
		if (unionKinds(signal) === "Failed") errors.push(signal);
	});

	// When: the producer fails
	sender.fail("offline");

	// Then: the subscriber heard the failure
	assertEquals(errors.length, 1);
});

Deno.test("closing a sender delivers Closed by sender once, and ends its lifetime", () => {
	// Given: a channel with a subscriber
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const { heard, observer } = heardOf<number>();
	subscribe(receiver, observer);

	// When: the sender is closed twice
	sender.close();
	sender.close();

	// Then: one Closed was heard, the lifetime ended, and sends are refused
	assertEquals(heard, ["Closed"]);
	assertEquals(unionKinds(sender.lifetime().phase()), "Ended");
	assertEquals(unionKinds(sender.send(1)), "Err");
});

Deno.test("using closes a sender at the end of its scope", () => {
	// Given: a channel whose sender is bound with using
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const { heard, observer } = heardOf<number>();
	subscribe(receiver, observer);

	// When: the scope ends
	{
		using scoped = sender;
		scoped.send(1);
	}

	// Then: the subscriber heard the value, then Closed
	assertEquals(heard, ["Next", "Closed"]);
});

Deno.test("a sender over your own sink delivers to it", () => {
	// Given: a sender over a sink that records what it is given
	const sunk: string[] = [];
	const sender = new Sender<string>({
		deliver: (signal) => {
			sunk.push(unionKinds(signal));
			return Ok(undefined);
		},
		panics: definePanicRuntime(),
	});

	// When: it sends and closes
	sender.send("a");
	sender.close();

	// Then: the sink got both signals
	assertEquals(sunk, ["Next", "Closed"]);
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
	assertEquals(unionKinds(narrow.send("a")), "Ok");
	assertEquals(typeof misuse, "function");
});

Deno.test("a Sender is contravariant in its error type", () => {
	// Given: a sender that may fail with any string
	const { sender } = channel<number, string>({ panics: definePanicRuntime() });

	// When: it is narrowed to one error, and widened (never run)
	const narrow: Sender<number, "offline"> = sender;
	const misuse = (): void => {
		// @ts-expect-error: widening a sender's error type is rejected
		const _wide: Sender<number, string | number> = sender;
	};

	// Then: the narrowed sender still fails with its error
	assertEquals(unionKinds(narrow.fail("offline")), "Ok");
	assertEquals(typeof misuse, "function");
});

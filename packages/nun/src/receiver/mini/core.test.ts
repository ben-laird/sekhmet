import { unionKinds } from "@sekhmet/enum/core/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { closed } from "@/src/signal/mini/accessors.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { channel } from "./channel.ts";
import { close, iterate, lifetime, Receiver, subscribe } from "./core.ts";

function kindsOf<T>(receiver: Receiver<T>): string[] {
	const heard: string[] = [];
	subscribe(receiver, (signal) => void heard.push(unionKinds(signal)));
	return heard;
}

Deno.test("anyone may subscribe to a receiver, and every subscriber hears every signal", () => {
	// Given: a channel with two subscribers
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	const first = kindsOf(receiver);
	const second = kindsOf(receiver);

	// When: a value and a terminal are sent
	sender.send("a");
	sender.done();

	// Then: both heard both
	assertEquals(
		first,
		["Next", "Done"],
		"the first subscriber should hear every signal",
	);

	assertEquals(
		second,
		["Next", "Done"],
		"the second subscriber should hear every signal",
	);
});

Deno.test("closing a receiver delivers Closed by receiver once, and refuses its sender", () => {
	// Given: a channel with a subscriber
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	const closings: unknown[] = [];
	subscribe(receiver, (signal) => void closings.push(closed(signal)));

	// When: the receiver is closed twice, and the sender sends
	close(receiver);
	close(receiver);
	const sent = sender.send("late");

	// Then: one Closed by receiver was heard, the send was refused, and the
	// sender's own lifetime is untouched
	assertEquals(
		closings.length,
		1,
		"the receiver's subscribers should hear Closed once",
	);

	assertEquals(
		unionKinds(lifetime(receiver).phase()),
		"Ended",
		"closing should end the receiver's lifetime",
	);

	assertEquals(
		unionKinds(sent),
		"Err",
		"a send after the receiver closed should be refused",
	);

	assertEquals(
		unionKinds(sender.lifetime().phase()),
		"Alive",
		"closing the receiver should leave the sender alive",
	);
});

Deno.test("a stream ending leaves the receiver itself alive, and a late subscriber hears the end", () => {
	// Given: a channel whose sender closed
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	sender.close();

	// When: someone subscribes afterwards
	const late = kindsOf(receiver);

	// Then: they heard the terminal at once, and the receiver is still alive
	assertEquals(
		late,
		["Closed"],
		"a late subscriber should hear Closed at once",
	);

	assertEquals(
		unionKinds(lifetime(receiver).phase()),
		"Alive",
		"the source receiver should stay alive",
	);
});

Deno.test("using closes a receiver at the end of its scope", () => {
	// Given: a subscriber on a receiver bound with using
	const { receiver } = channel<string>({ panics: definePanicRuntime() });
	const heard = kindsOf(receiver);

	// When: the scope ends
	{
		using _scoped = receiver;
	}

	// Then: the subscriber heard Closed
	assertEquals(
		heard,
		["Closed"],
		"the subscriber should hear Closed by receiver",
	);
});

Deno.test("a Receiver is covariant in its value type", () => {
	// Given: a receiver of "a"
	const { receiver } = channel<"a">({ panics: definePanicRuntime() });

	// When: it is widened, and a wide one narrowed (never run)
	const wide: Receiver<string> = receiver;
	const misuse = (): void => {
		// @ts-expect-error: narrowing a receiver's value type is rejected
		const _narrow: Receiver<"a"> = wide;
	};

	// Then: the widened receiver still is one
	assertEquals(
		wide instanceof Receiver,
		true,
		"the widened receiver should still be a Receiver",
	);

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

Deno.test("a receiver can't send: it has no send, done, fail or deliver", () => {
	// Given: a receiver
	const { receiver } = channel<number>({ panics: definePanicRuntime() });

	// When: its members are read

	// Then: none of them sends
	for (const name of ["send", "done", "fail", "deliver"]) {
		assertEquals(
			name in receiver,
			false,
			"the receiver should hold no sending method",
		);
	}
});

Deno.test("for await iterates the signals, the terminal included, then stops", async () => {
	// Given: a channel whose signals were sent before the loop starts reading
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const signals = iterate(receiver);
	sender.send(1);
	sender.send(2);
	sender.close();

	// When: the loop reads them
	const heard: string[] = [];
	for await (const signal of signals) {
		heard.push(unionKinds(signal));
	}

	// Then: it read each, the terminal last
	assertEquals(
		heard,
		["Next", "Next", "Closed"],
		"the subscriber should hear every signal in order",
	);
	assertType<
		IsExact<typeof signals, AsyncIterableIterator<Signal<number>, undefined>>
	>(true);
});

Deno.test("for await waits for signals sent later", async () => {
	// Given: a loop already waiting on a receiver
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const reading = (async () => {
		const heard: string[] = [];
		for await (const signal of receiver) {
			heard.push(unionKinds(signal));
		}
		return heard;
	})();

	// When: signals arrive after a turn of the event loop
	await Promise.resolve();
	sender.send(1);
	await Promise.resolve();
	sender.done();

	// Then: the loop read them and ended
	assertEquals(
		await reading,
		["Next", "Done"],
		"the loop should read each signal, the terminal last",
	);
});

Deno.test("breaking out of for await closes its subscription", async () => {
	// Given: a loop that breaks on the first value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const signals = iterate(receiver);
	sender.send(1);

	// When: it breaks, then another value arrives
	for await (const _signal of signals) {
		break;
	}
	sender.send(2);
	const after = await signals.next();

	// Then: the iterator is finished and buffered nothing more
	assertEquals(
		after.done,
		true,
		"the iterator should be done after it is returned",
	);
});

Deno.test("a Receiver is covariant in its error type, and E = never can't fail", () => {
	// Given: a receiver that can't fail, and one failing with a narrow error
	const panics = definePanicRuntime();
	const infallible = channel<number>({ panics });
	const narrow = channel<number, "offline">({ panics });

	// When: each is widened to a wider error type, and a wide one narrowed (never run)
	const widened: Receiver<number, string> = narrow.receiver;
	const anyError: Receiver<number, string> = infallible.receiver;
	const misuse = (): void => {
		// @ts-expect-error: narrowing a receiver's error type is rejected
		const _narrowed: Receiver<number, "offline"> = widened;
		// @ts-expect-error: a sender that can't fail has no error to fail with
		infallible.sender.fail("offline");
	};

	// Then: both widenings hold, and the misuses never compiled
	assertEquals(
		[widened, anyError].every((r) => r instanceof Receiver),
		true,
		"widened receivers should still be Receivers",
	);

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

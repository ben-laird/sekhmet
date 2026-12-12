/**
 * Main's `firstWhere`: the method settles a main `Vow` of a main `Outcome`
 * of a main `Result`, whose `Err` holds the stream's main end.
 */

import { Result } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { Outcome } from "@sekhmet/panic/outcome";
import { Vow } from "@sekhmet/vow";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { channel } from "@/src/channel/channel.ts";
import { Ending } from "@/src/ending/main/mod.ts";

Deno.test("main firstWhere settles a main Vow of a main Outcome of a main Result", async () => {
	/** The value the wait is for. */
	const TARGET = 100;

	// Given: a main channel and a wait for TARGET
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const caughtUp = receiver.firstWhere((offset) => offset >= TARGET);

	// When: the target arrives
	sender.send(TARGET);
	const outcome = await caughtUp.wait();

	// Then: every layer is main, holding the value
	assertInstanceOf(caughtUp, Vow, "the wait should be a main Vow");

	assertInstanceOf(outcome, Outcome, "its outcome should be main");

	assertInstanceOf(outcome.unwrap(), Result, "its result should be main");

	assertEquals(outcome.unwrap().unwrap(), TARGET, "it should hold the value");
});

Deno.test("main firstWhere's Err holds the stream's main end", async () => {
	// Given: a main channel and a wait for a value that never comes
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const negative = receiver.firstWhere((n) => n < 0);

	// When: the sender closes
	sender.close();
	const end = (await negative.wait()).unwrap().unwrapErr();

	// Then: the end is a main Ending, closed by the sender
	assertInstanceOf(end, Ending, "the end should be a main Ending");

	assertEquals(
		end.closed().isSomeAnd(({ by }) => by === "sender"),
		true,
		"the end should be the sender's close",
	);
});

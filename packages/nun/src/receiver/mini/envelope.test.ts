import { isolate, union } from "@sekhmet/enum/core/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { VirtualScheduler } from "@/src/scheduler/scheduler.ts";
import { channel } from "./channel.ts";
import { type Receiver, subscribe } from "./core.ts";
import { type Envelope, stamp, unwrap } from "./envelope.ts";
// `let` is a reserved word in strict code, so it is reached through its module
import * as letModule from "./let.ts";

function valuesOf<T>(receiver: Receiver<T>): T[] {
	const values: T[] = [];
	subscribe(receiver, (signal) => {
		if (isolate(signal, "Next")) values.push(union(signal));
	});
	return values;
}

Deno.test("stamp numbers each value from 0 and stamps the scheduler's time", () => {
	// Given: a stamped channel on virtual time
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	const stamped = valuesOf(stamp<string>({ scheduler })(receiver));

	// When: values arrive at 5 and 20
	scheduler.schedule({ work: () => void sender.send("a"), delay: 5 });
	scheduler.schedule({ work: () => void sender.send("b"), delay: 20 });
	scheduler.run();

	// Then: each has its position and time
	assertEquals(
		stamped,
		[
			{ seq: 0, time: 5, payload: "a" },
			{ seq: 1, time: 20, payload: "b" },
		],
		"each envelope should hold its sequence number, time and payload",
	);
});

Deno.test("each receiver a stamp is applied to counts on its own", () => {
	// Given: one stamp applied to two channels
	const scheduler = new VirtualScheduler();
	const panics = definePanicRuntime();
	const stampAll = stamp<string>({ scheduler });
	const first = channel<string>({ panics });
	const second = channel<string>({ panics });
	const one = valuesOf(stampAll(first.receiver));
	const two = valuesOf(stampAll(second.receiver));

	// When: each sends once
	first.sender.send("x");
	second.sender.send("y");

	// Then: both started at 0
	assertEquals(
		[...one, ...two].map((envelope) => envelope.seq),
		[0, 0],
		"each stamped receiver should count from zero",
	);
});

Deno.test("unwrap after stamp gives back the bare payloads", () => {
	// Given: a stamped then unwrapped channel, chained with let
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const stamped: Receiver<Envelope<number>> = letModule.let(
		receiver,
		stamp<number>({ scheduler }),
	);
	const bare = valuesOf(unwrap(stamped));

	// When: values flow
	sender.send(1);
	sender.send(2);

	// Then: the payloads came out as sent
	assertEquals(bare, [1, 2], "unwrap should hand back the payloads");
});

Deno.test("let hands the receiver to a function and returns its result", () => {
	// Given: a receiver and a function of it
	const { receiver } = channel<number>({ panics: definePanicRuntime() });

	// When: let applies it
	const result = letModule.let(receiver, (self) => self === receiver);

	// Then: the function got the receiver itself
	assertEquals(
		result,
		true,
		"let should hand the receiver itself to its function",
	);
});

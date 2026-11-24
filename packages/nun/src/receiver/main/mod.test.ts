/** The main Receiver. */

import { isolate, union } from "@sekhmet/enum/core/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { channel } from "@/src/channel/channel.ts";
import { VirtualScheduler } from "@/src/scheduler/scheduler.ts";
import * as mini from "../mini/mod.ts";
import { type Envelope, Receiver, stamp } from "./mod.ts";

function valuesOf<T>(receiver: mini.Receiver<T>): T[] {
	const values: T[] = [];
	mini.subscribe(receiver, (signal) => {
		if (isolate(signal, "Next")) values.push(union(signal));
	});
	return values;
}

Deno.test("main Receiver is a mini one, and fromMini views a mini one over the same node", () => {
	// Given: a mini channel and its receiver's main view
	const { sender, receiver } = mini.channel<number>({
		panics: definePanicRuntime(),
	});
	const view = Receiver.fromMini(receiver);

	// When: the view is subscribed and a value sent
	const values = valuesOf(view);
	sender.send(1);

	// Then: the view is main and mini, hears the same node, and a main
	// receiver views as itself
	assertInstanceOf(view, Receiver);
	assertInstanceOf(view, mini.Receiver);
	assertEquals(values, [1]);
	assertStrictEquals(Receiver.fromMini(view), view);
});

Deno.test("every combinator method returns a main Receiver, so chains go on", () => {
	// Given: a main channel and a virtual clock
	const scheduler = new VirtualScheduler();
	const panics = definePanicRuntime();
	const words = channel<string>({ panics });
	const numbers = channel<number>({ panics });

	// When: a chain uses every combinator
	const chained = words.receiver
		.map((text) => text.length)
		.merge(numbers.receiver)
		.filter((n) => n > 1)
		.debounce({ delay: 10, scheduler })
		.let(stamp<number>({ scheduler }))
		.unwrap()
		.map((n) => n * 100);
	// {}
	const values = valuesOf(chained);
	words.sender.send("hello");
	scheduler.run();

	// Then: each step returned a main Receiver, and the value came through
	assertInstanceOf(chained, Receiver);
	assertType<IsExact<typeof chained, Receiver<number>>>(true);
	assertEquals(values, [500]);
});

Deno.test("let(stamp(...)) chains a userland combinator and stays main", () => {
	// Given: a main channel on virtual time
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});

	// When: it is stamped through let
	const stamped = receiver.let(stamp<string>({ scheduler }));
	const values = valuesOf(stamped);
	sender.send("a");

	// Then: the result is a main Receiver of envelopes
	assertInstanceOf(stamped, Receiver);
	assertType<IsExact<typeof stamped, Receiver<Envelope<string>>>>(true);
	assertEquals(values, [{ seq: 0, time: 0, payload: "a" }]);
});

Deno.test("unwrap is a method only for a receiver of envelopes", () => {
	// Given: a receiver of numbers
	const { receiver } = channel<number>({ panics: definePanicRuntime() });

	// When: unwrap is called on it (never run)
	const misuse = (): void => {
		// @ts-expect-error: a Receiver<number> holds no envelopes
		receiver.unwrap();
	};

	// Then: it doesn't compile
	assertEquals(typeof misuse, "function");
});

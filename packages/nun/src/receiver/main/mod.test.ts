/** The main Receiver: a mini one with methods, handing out main values. */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Result } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { Outcome } from "@sekhmet/panic/outcome";
import { Vow } from "@sekhmet/vow";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { channel } from "@/src/channel/channel.ts";
import { Ending } from "@/src/ending/main/mod.ts";
import { VirtualScheduler } from "@/src/scheduler/scheduler.ts";
import { Signal } from "@/src/signal/main/mod.ts";
import { Subscription } from "@/src/subscription/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { type Envelope, operator, Receiver, stamp } from "./mod.ts";

/** Subscribes to a receiver, recording the values it hears. */
function valuesOf<T, R>(receiver: Receiver<T, R>): T[] {
	const values: T[] = [];
	receiver.subscribe((signal) => {
		if (signal.isNext()) values.push(signal.unwrap());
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
	assertInstanceOf(view, Receiver, "a view should be main");

	assertInstanceOf(view, mini.Receiver, "a view should be mini");

	assertEquals(values, [1], "the view should hear the mini receiver's node");

	assertStrictEquals(
		Receiver.fromMini(view),
		view,
		"fromMini should return a main receiver as itself",
	);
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
		.merge([numbers.receiver])
		.filter((n) => n > 1)
		.debounce({ delay: 10, scheduler })
		.through(stamp({ scheduler }))
		.unwrap()
		.map((n) => n * 100);
	// {}
	const values = valuesOf(chained);
	words.sender.send("hello");
	scheduler.run();

	// Then: each step returned a main Receiver, and the value came through
	assertInstanceOf(
		chained,
		Receiver,
		"the chain should end in a main Receiver",
	);

	assertType<IsExact<typeof chained, Receiver<number>>>(true);

	assertEquals(values, [500], "the value should come through every step");
});

Deno.test("through(stamp(...)) chains a userland combinator and stays main", () => {
	// Given: a main channel on virtual time
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});

	// When: it is stamped through let
	const stamped = receiver.through(stamp({ scheduler }));
	const values = valuesOf(stamped);
	sender.send("a");

	// Then: the result is a main Receiver of envelopes
	assertInstanceOf(
		stamped,
		Receiver,
		"through should hand out a main Receiver",
	);

	assertType<IsExact<typeof stamped, Receiver<Envelope<string>>>>(true);

	assertEquals(
		values,
		[{ seq: 0, time: 0, payload: "a" }],
		"the value should arrive in an envelope",
	);
});

Deno.test("observers of a main Receiver hear main Signals; mini observers hear mini ones", () => {
	// Given: a main channel, with one observer through main and one through mini
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heardMain: boolean[] = [];
	const heardMini: boolean[] = [];
	const values: number[] = [];
	receiver
		.map((n) => n * 2)
		.subscribe((signal) => {
			heardMain.push(signal instanceof Signal);
			if (signal.isNext()) values.push(signal.unwrap());
		});
	mini.subscribe(receiver, (signal) => {
		heardMini.push(signal instanceof Signal);
	});

	// When: a value and a terminal are sent
	sender.send(21);
	sender.done();

	// Then: the main observer got main Signals, with their methods; mini got mini
	assertEquals(
		heardMain,
		[true, true],
		"a main observer should hear main Signals",
	);

	assertEquals(
		heardMini,
		[false, false],
		"a mini observer should hear mini Signals",
	);

	assertEquals(values, [42], "the main observer should read the mapped value");
});

Deno.test("a main observer is handed its own main Subscription, and can close it to hear one message", () => {
	/** The one message the closing observer hears. */
	const FIRST = 1;

	/** A message sent after it closed. */
	const SECOND = 2;

	// Given: one main observer that closes its own subscription at its first
	// value, and another that hears every value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heardOnce: number[] = [];
	const handed: Subscription<Ending>[] = [];
	const once = receiver.subscribe((signal, subscription) => {
		handed.push(subscription);
		if (signal.isNext()) {
			heardOnce.push(signal.unwrap());
			subscription.close();
		}
	});
	const other = valuesOf(receiver);

	// When: two values and an end are sent
	sender.send(FIRST);
	sender.send(SECOND);
	sender.done();

	// Then: it was handed the main subscription subscribe returns, heard one
	// value and is Unsubscribed; the other heard every value
	assertInstanceOf(
		handed[0],
		Subscription,
		"a main observer should be handed a main Subscription",
	);

	assertStrictEquals(
		handed[0],
		once,
		"the observer should be handed the subscription subscribe returns",
	);

	assertEquals(
		heardOnce,
		[FIRST],
		"an observer that closed its subscription should hear nothing more",
	);

	assertEquals(
		once.status().isUnsubscribed(),
		true,
		"a subscription its observer closed should be Unsubscribed",
	);

	assertEquals(
		other,
		[FIRST, SECOND],
		"the other observers should still hear every value",
	);
});

Deno.test("a main observer on an already-ended receiver reads its main Subscription without a throw", () => {
	// Given: a main channel whose stream already ended
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	sender.done();

	// When: an observer that reads its own subscription subscribes
	const ended: boolean[] = [];
	const handed: Subscription<Ending>[] = [];
	const late = receiver.subscribe((_signal, subscription) => {
		handed.push(subscription);
		ended.push(subscription.status().isEnded());
	});

	// Then: during subscribe it read Ended through main's methods, from the
	// main subscription subscribe returns
	assertEquals(
		ended,
		[true],
		"the observer should read its subscription's Ended status, not throw",
	);

	assertInstanceOf(
		handed[0],
		Subscription,
		"the observer should be handed a main Subscription",
	);

	assertStrictEquals(
		handed[0],
		late,
		"the observer should be handed the subscription subscribe returns",
	);
});

Deno.test("values on a main Receiver ends with a main Vow of a main Outcome of a main end", async () => {
	// Given: a main receiver read with values() before anything is sent
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const numbers = receiver.values();
	sender.send(1);
	sender.done();

	// When: the loop drains it, and its end is read
	const heard: number[] = [];
	for await (const n of numbers) {
		heard.push(n);
	}
	const outcome = await numbers.ended.wait();

	// Then: it yielded the value, and every layer of the end is main
	assertEquals(heard, [1], "values should yield the plain values");

	assertInstanceOf(numbers.ended, Vow, "ended should be a main Vow");

	assertInstanceOf(outcome, Outcome, "the end should be a main Outcome");

	assertInstanceOf(outcome.unwrap(), Ending, "the end should be a main Ending");

	assert(outcome.unwrap().isDone(), "the end should be Done");
});

Deno.test("main values with preventCancel pauses at a break, and the next loop resumes with a main end", async () => {
	/** The value sent while the iterator is paused. */
	const WHILE_PAUSED = 2;

	// Given: a main receiver read with values({ preventCancel: true })
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const numbers = receiver.values({ preventCancel: true });
	sender.send(1);

	// When: a loop breaks at the first value, a value and the end arrive
	// while it is paused, and another loop reads on
	let first: number | undefined;
	for await (const n of numbers) {
		first = n;
		break;
	}
	sender.send(WHILE_PAUSED);
	const pausedObservers = receiver.meta.audience().observers();
	sender.done();
	const rest: number[] = [];
	for await (const n of numbers) {
		rest.push(n);
	}

	// Then: the second loop read what arrived while paused, the paused
	// iterator stayed one observer, and ended is a main Outcome of Done
	assertEquals(first, 1, "the first loop should read the first value");

	assertEquals(
		rest,
		[WHILE_PAUSED],
		"the next loop should read what arrived while paused",
	);

	assertEquals(
		pausedObservers,
		1,
		"a paused iterator should stay one observer",
	);

	const outcome = await numbers.ended.wait();

	assertInstanceOf(outcome, Outcome, "the end should be a main Outcome");

	assert(outcome.unwrap().isDone(), "the end should be Done");
});

Deno.test("main operator hands its observer main Signals, and returns a main Receiver", () => {
	// Given: a main operator recording whether each signal it hears is main
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const kinds: boolean[] = [];
	const output = operator({
		source: receiver,
		start: (sink) => {
			return {
				observer: (signal) => {
					kinds.push(signal instanceof Signal);
					core.match(signal)({ Next: sink.send, Ended: sink.forward });
				},
			};
		},
	});
	const values = valuesOf(output);

	// When: a value and the end are sent
	sender.send(1);
	sender.done();

	// Then: both signals were main, the value passed, and the output is main
	assertEquals(kinds, [true, true], "the observer should hear main Signals");

	assertEquals(values, [1], "the sink should send the value on");

	assertInstanceOf(output, Receiver, "operator should return a main Receiver");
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
	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

Deno.test("main merge infers mapped inputs as a tuple, so each keeps its type", () => {
	// Given: a number receiver, and string and boolean arms built by map
	const panics = definePanicRuntime();
	const numbers = channel<number>({ panics });
	const words = channel<string>({ panics });

	// When: they are merged with mapped arms
	const merged = numbers.receiver.merge([
		words.receiver.map((word) => word.length > 0),
		words.receiver.map((word): string => word.toUpperCase()),
	]);

	// Then: the merge is a receiver of the union of their values
	assertType<IsExact<typeof merged, Receiver<number | boolean | string>>>(true);
});

Deno.test("for await over a main Receiver is main values(): its ended is a main Vow of a main Outcome", async () => {
	// Given: a main receiver's own async iterator, taken before anything is sent
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const numbers = receiver[Symbol.asyncIterator]();
	sender.send(1);
	sender.done();

	// When: a for await loop drains it, and its end is read
	const heard: number[] = [];
	for await (const n of numbers) {
		heard.push(n);
	}
	const outcome = await numbers.ended.wait();

	// Then: it yielded the value, and its end is main throughout
	assertEquals(heard, [1], "for await should yield the plain values");

	assertInstanceOf(numbers.ended, Vow, "ended should be a main Vow");

	assertInstanceOf(outcome, Outcome, "the end should be a main Outcome");

	assertInstanceOf(outcome.unwrap(), Ending, "the end should be a main Ending");
});

Deno.test("a main receiver's ends are main values, named with main imports", () => {
	// Given: a main channel of Results, and its fail-fast view
	const { sender, receiver } = channel<Result<number, string>>({
		panics: definePanicRuntime(),
	});
	const prices: Receiver<number, Result<Ending, string>> = receiver.failFast();
	const ends: unknown[] = [];
	prices.subscribe((signal) => {
		if (signal.isEnded()) ends.push(signal.unwrapEnded().unwrap());
	});

	// When: the source fails
	sender.send(Err("offline"));

	// Then: the end is a main Result, its type as main imports spell it
	assertType<
		IsExact<typeof receiver, Receiver<Result<number, string>, Ending>>
	>(true);

	const [end] = ends;

	assertInstanceOf(end, Result, "failFast's end should be a main Result");
});

Deno.test("main operator's carry gets the source's main end", () => {
	// Given: a main operator carrying its source's end into a tagged record
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const carried: unknown[] = [];
	const output = operator({
		source: receiver,
		carry: (end) => {
			carried.push(end);
			return { end };
		},
		start: (sink) => {
			return {
				observer: (signal) => {
					core.match(signal)({ Next: sink.send, Ended: () => undefined });
				},
			};
		},
	});

	// When: nothing more happens (carry runs as the operator is applied)
	const [end] = carried;

	// Then: carry got the source's close as a main Ending
	assertInstanceOf(end, Ending, "carry should get a main Ending");

	assertInstanceOf(output, Receiver, "the output should be a main Receiver");
});

Deno.test("switchLatest and mergeAll are methods of a receiver of receivers, and return main Receivers", () => {
	// Given: a main stream of main receivers, and one inner
	const panics = definePanicRuntime();
	const connections = channel<Receiver<string>>({ panics });
	const connection = channel<string>({ panics });

	// When: it is flattened both ways, and the inner sends
	const latest = connections.receiver.switchLatest();
	const all = connections.receiver.mergeAll();
	const heardLatest = valuesOf(latest);
	const heardAll = valuesOf(all);
	connections.sender.send(connection.receiver);
	connection.sender.send("line");

	// Then: both are main Receivers that heard the inner's value
	assertInstanceOf(latest, Receiver, "switchLatest should return main");

	assertInstanceOf(all, Receiver, "mergeAll should return main");

	assertType<IsExact<typeof latest, Receiver<string>>>(true);
	assertType<IsExact<typeof all, Receiver<string>>>(true);

	assertEquals(
		[...heardLatest, ...heardAll],
		["line", "line"],
		"each flatten should pass the inner's value on",
	);
});

import { match, unionKinds } from "@sekhmet/enum/core/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Signal } from "@/src/signal/mini/core.ts";
import { channel } from "./channel.ts";
import { close, lifetime, type Receiver, subscribe } from "./core.ts";
import { filter, map } from "./transform.ts";

function describe(signal: Signal<unknown, unknown>): string {
	return match(signal)({
		Next: (value) => `next ${String(value)}`,
		Done: () => "done",
		Failed: (error) => `failed ${String(error)}`,
		Closed: ({ by }) => `closed by ${by}`,
		Panicked: (payload) => `panicked ${String(payload)}`,
	});
}

function heardOf<T>(receiver: Receiver<T, unknown>): string[] {
	const heard: string[] = [];
	subscribe(receiver, (signal) => void heard.push(describe(signal)));
	return heard;
}

Deno.test("map maps values and passes Closed's by through", () => {
	// Given: a mapped channel
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf(map(receiver, (n) => n * 2));

	// When: a value is sent and the sender closes
	sender.send(21);
	sender.close();

	// Then: the value was mapped and the closer kept
	assertEquals(heard, ["next 42", "closed by sender"]);
});

Deno.test("map passes Done and Failed through", () => {
	// Given: two mapped channels
	const panics = definePanicRuntime();
	const finished = channel<number>({ panics });
	const failing = channel<number, string>({ panics });
	const done = heardOf(map(finished.receiver, String));
	const failed = heardOf(map(failing.receiver, String));

	// When: one finishes and one fails
	finished.sender.done();
	failing.sender.fail("offline");

	// Then: each terminal passed through
	assertEquals(done, ["done"]);
	assertEquals(failed, ["failed offline"]);
});

Deno.test("map obeys the functor laws over a stream", () => {
	// Given: a source and two functions
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const f = (n: number): number => n + 1;
	const g = (n: number): number => n * 10;
	const identity = heardOf(map(receiver, (n) => n));
	const plain = heardOf(receiver);
	const composed = heardOf(map(receiver, (n) => g(f(n))));
	const chained = heardOf(map(map(receiver, f), g));

	// When: values flow
	for (const n of [1, 2, 3]) sender.send(n);
	sender.done();

	// Then: mapping identity changes nothing, and mapping twice is mapping the composition
	assertEquals(identity, plain);
	assertEquals(chained, composed);
});

Deno.test("a mapping that throws is reported once and ends the mapped stream with Panicked", () => {
	// Given: a quiet runtime and a mapping that throws on 2
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));
	const { sender, receiver } = channel<number>({ panics });
	const mapped = map(receiver, (n) => {
		if (n === 2) throw new Error("bad value");
		return n;
	});
	const heard = heardOf(mapped);
	const direct = heardOf(receiver);

	// When: three values flow
	for (const n of [1, 2, 3]) sender.send(n);

	// Then: the mapped stream ended at the panic, reported once; the source
	// and its other subscribers flowed on; the mapped receiver stays alive
	assertEquals(heard, ["next 1", "panicked Error: bad value"]);
	assertEquals(direct, ["next 1", "next 2", "next 3"]);
	assertEquals(reported.length, 1);
	assertEquals(unionKinds(lifetime(mapped).phase()), "Alive");
});

Deno.test("filter keeps the values a predicate holds for, and every terminal", () => {
	// Given: an even filter
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf(filter(receiver, (n) => n % 2 === 0));

	// When: values flow and the sender closes
	for (const n of [1, 2, 3, 4]) sender.send(n);
	sender.close();

	// Then: only evens, then the terminal
	assertEquals(heard, ["next 2", "next 4", "closed by sender"]);
});

Deno.test("filter with a type guard narrows the values' type", () => {
	// Given: a receiver of numbers and strings
	const { receiver } = channel<number | string>({
		panics: definePanicRuntime(),
	});

	// When: it is filtered by a guard
	const numbers = filter(receiver, (v): v is number => typeof v === "number");

	// Then: the result is a receiver of numbers
	assertType<IsExact<typeof numbers, Receiver<number>>>(true);
});

Deno.test("closing a derived receiver severs only its own subscribers", () => {
	// Given: a source with a direct subscriber and a mapped one
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const direct = heardOf(receiver);
	const mapped = map(receiver, (n) => n);
	const derived = heardOf(mapped);

	// When: the mapped receiver closes, then a value is sent
	close(mapped);
	const sent = sender.send(1);

	// Then: the mapped subscriber heard Closed by receiver; the source flows on
	assertEquals(derived, ["closed by receiver"]);
	assertEquals(direct, ["next 1"]);
	assertEquals(unionKinds(sent), "Ok");
	assertEquals(unionKinds(lifetime(receiver).phase()), "Alive");
});

Deno.test("a predicate that throws ends the filtered stream with Panicked", () => {
	// Given: a quiet runtime and a predicate that throws on 2
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<number>({ panics });
	const heard = heardOf(
		filter(receiver, (n) => {
			if (n === 2) throw "bad predicate";
			return true;
		}),
	);

	// When: three values flow
	for (const n of [1, 2, 3]) sender.send(n);

	// Then: the filter stopped at the panic, and said so downstream
	assertEquals(heard, ["next 1", "panicked bad predicate"]);
});

import * as core from "@sekhmet/enum/core/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Ending } from "@/src/ending/mini/core.ts";
import * as ending from "@/src/ending/mini/match.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { match } from "@/src/signal/mini/match.ts";
import { channel } from "./channel.ts";
import { close, lifetime, type Receiver, subscribe } from "./core.ts";
import { filter, map } from "./transform.ts";

/** What was thrown: a boundary wraps a foreign throw in a Panic caused by it. */
function thrownBy(payload: unknown): unknown {
	return payload instanceof Panic ? payload.cause : payload;
}

/** An end as text: `done`, `closed by …` or `panicked …`. */
function describeEnd(outcome: Outcome<Ending>): string {
	return core.match(outcome)({
		Ok: (end) => {
			return ending.match(end)({
				Done: () => "done",
				Closed: ({ by }) => `closed by ${by}`,
			});
		},
		Panicked: (payload) => `panicked ${String(thrownBy(payload))}`,
	});
}

/** A signal as text: `next …`, or its end. */
function describe(signal: Signal<unknown>): string {
	return match(signal)({
		Next: (value) => `next ${String(value)}`,
		Ended: describeEnd,
	});
}

function heardOf<T>(receiver: Receiver<T>): string[] {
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
	assertEquals(
		heard,
		["next 42", "closed by sender"],
		"map should map the value and pass Closed's by through",
	);
});

Deno.test("map passes Done through", () => {
	// Given: a mapped channel
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const done = heardOf(map(receiver, String));

	// When: the sender finishes
	sender.done();

	// Then: the end passed through
	assertEquals(done, ["done"], "map should pass Done through");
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
	assertEquals(identity, plain, "mapping by identity should change nothing");

	assertEquals(
		chained,
		composed,
		"mapping twice should be mapping the composition",
	);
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
	assertEquals(
		heard,
		["next 1", "panicked Error: bad value"],
		"the mapped stream should end with Panicked at the bug",
	);

	assertEquals(
		direct,
		["next 1", "next 2", "next 3"],
		"the source's other subscribers should flow on",
	);

	assertEquals(reported.length, 1, "the panic should be reported once");

	assertEquals(
		core.unionKinds(lifetime(mapped).phase()),
		"Alive",
		"the mapped receiver should stay alive",
	);
});

Deno.test("filter keeps the values a predicate holds for, and every end", () => {
	// Given: an even filter
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf(filter(receiver, (n) => n % 2 === 0));

	// When: values flow and the sender closes
	for (const n of [1, 2, 3, 4]) sender.send(n);
	sender.close();

	// Then: only evens, then the end
	assertEquals(
		heard,
		["next 2", "next 4", "closed by sender"],
		"filter should keep the values it holds for, and the end",
	);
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
	assertEquals(
		derived,
		["closed by receiver"],
		"closing the derived receiver should close it by receiver",
	);

	assertEquals(
		direct,
		["next 1"],
		"the source's direct subscriber should flow on",
	);

	assertEquals(
		core.unionKinds(sent),
		"Ok",
		"the source should still accept sends",
	);

	assertEquals(
		core.unionKinds(lifetime(receiver).phase()),
		"Alive",
		"the source receiver should stay alive",
	);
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
	assertEquals(
		heard,
		["next 1", "panicked bad predicate"],
		"the filtered stream should end with Panicked at the bug",
	);
});

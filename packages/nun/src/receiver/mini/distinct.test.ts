/** `distinct`: only changes pass. */

import { unionKinds } from "@sekhmet/enum/core/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { inspect } from "@/src/signal/mini/transform.ts";
import { channel } from "./channel.ts";
import { type Receiver, subscribe } from "./core.ts";
import { distinct } from "./distinct.ts";

/** Subscribes to a receiver, recording the values it hears. */
function valuesOf<T, R>(receiver: Receiver<T, R>): T[] {
	const heard: T[] = [];
	subscribe(receiver, (signal) => {
		inspect(signal, (value) => void heard.push(value));
	});
	return heard;
}

Deno.test("distinct drops each value equal to the one just before it", () => {
	// Given: a distinct view of a channel
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = valuesOf(distinct(receiver));

	// When: runs of equal values are sent
	for (const n of [1, 1, 2, 2, 1]) {
		sender.send(n);
	}

	// Then: each run came through once
	assertEquals(heard, [1, 2, 1], "only changes should pass");
});

Deno.test("distinct compares with Object.is by default", () => {
	// Given: a distinct view of a channel of numbers
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = valuesOf(distinct(receiver));

	// When: NaN twice, then 0 and -0
	for (const n of [Number.NaN, Number.NaN, 0, -0]) {
		sender.send(n);
	}

	// Then: NaN repeats, and 0 and -0 differ, as Object.is says
	assertEquals(
		heard,
		[Number.NaN, 0, -0],
		"NaN should equal NaN, and -0 should differ from 0",
	);
});

Deno.test("distinct takes an equals for values that are equal but not identical", () => {
	// Given: a distinct view comparing tabs by id
	const { sender, receiver } = channel<{ readonly id: string }>({
		panics: definePanicRuntime(),
	});
	const heard = valuesOf(
		distinct(receiver, { equals: (previous, next) => previous.id === next.id }),
	);

	// When: two fresh objects for the same tab, then another tab
	sender.send({ id: "home" });
	sender.send({ id: "home" });
	sender.send({ id: "settings" });

	// Then: the second home was dropped
	assertEquals(
		heard.map((tab) => tab.id),
		["home", "settings"],
		"equals should decide what repeats",
	);
});

Deno.test("each receiver distinct returns compares from its own first value", () => {
	// Given: one distinct view made before a value, and one after
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const early = valuesOf(distinct(receiver));
	sender.send(1);
	const late = valuesOf(distinct(receiver));

	// When: 1 is sent again
	sender.send(1);

	// Then: the early view dropped it; the late one had heard nothing yet
	assertEquals(early, [1], "the early view should drop the repeat");

	assertEquals(late, [1], "the late view should pass its first value");
});

Deno.test("distinct passes the end through", () => {
	// Given: a distinct view of a channel
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const kinds: string[] = [];
	subscribe(
		distinct(receiver),
		(signal) => void kinds.push(unionKinds(signal)),
	);

	// When: a value and the end are sent
	sender.send(1);
	sender.done();

	// Then: both came through
	assertEquals(kinds, ["Next", "Ended"], "the end should pass through");
});

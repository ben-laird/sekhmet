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

Deno.test("distinct drops each value equal to the last value it passed", () => {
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

/** How far apart two readings must be to count as a move. */
const TOLERANCE = 5;

/** Two readings closer than {@linkcode TOLERANCE} are the same. */
function withinTolerance(previous: number, next: number): boolean {
	return Math.abs(previous - next) < TOLERANCE;
}

Deno.test("distinct compares with the last value passed, so a tolerance filters jitter", () => {
	// Given: a distinct view that treats readings within the tolerance as the same
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = valuesOf(distinct(receiver, { equals: withinTolerance }));

	// When: a slow drift, each step smaller than the tolerance
	for (const n of [0, 3, 6, 9, 12]) {
		sender.send(n);
	}

	// Then: a reading passes once it is far enough from the last one passed
	assertEquals(
		heard,
		[0, 6, 12],
		"a drift should pass each time it moves the tolerance from the last value passed",
	);
});

Deno.test("with an equivalence, comparing with the last value passed drops each run to its first", () => {
	// Given: a distinct view comparing words without regard to case
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	const heard = valuesOf(
		distinct(receiver, {
			equals: (previous, next) => previous.toLowerCase() === next.toLowerCase(),
		}),
	);

	// When: runs of one word in different cases
	for (const word of ["Home", "HOME", "home", "Settings", "settings", "home"]) {
		sender.send(word);
	}

	// Then: each run came through once, as its first value
	assertEquals(
		heard,
		["Home", "Settings", "home"],
		"an equivalence should pass the first value of each run",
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

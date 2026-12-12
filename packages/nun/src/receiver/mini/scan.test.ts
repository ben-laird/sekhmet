/**
 * `scan`: a running fold that sends the accumulated value after each value,
 * never its `initial`, and passes the end through.
 */

import * as core from "@sekhmet/enum/core/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import { assertEquals } from "@std/assert";
import type { Ending } from "@/src/ending/mini/core.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { channel } from "./channel.ts";
import { type Receiver, subscribe } from "./core.ts";
import { scan } from "./scan.ts";

/** What was thrown: a boundary wraps a foreign throw in a Panic caused by it. */
function thrownBy(payload: unknown): unknown {
	return payload instanceof Panic ? payload.cause : payload;
}

/** An end as text: `done`, `closed by …` or `panicked …`. */
function describeEnd(outcome: Outcome<Ending>): string {
	return core.match(outcome)({
		Ok: (end) => {
			return core.match(end)({
				Done: () => "done",
				Closed: ({ by }) => `closed by ${by}`,
			});
		},
		Panicked: (payload) => `panicked ${String(thrownBy(payload))}`,
	});
}

/** A signal as text: `next …`, or its end. */
function describe(signal: Signal<unknown>): string {
	return core.match(signal)({
		Next: (value) => `next ${String(value)}`,
		Ended: describeEnd,
	});
}

/** Subscribes to a receiver, recording each signal it hears as text. */
function heardOf<T>(receiver: Receiver<T>): string[] {
	const heard: string[] = [];
	subscribe(receiver, (signal) => void heard.push(describe(signal)));
	return heard;
}

/** Adds a value to a running sum. */
function sum(total: number, n: number): number {
	return total + n;
}

Deno.test("scan sends the accumulated value after each value", () => {
	// Given: a running sum of a channel
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf(scan(receiver, { initial: 0, step: sum }));

	// When: three values flow, then the stream is done
	for (const n of [1, 2, 3]) {
		sender.send(n);
	}
	sender.done();

	// Then: each value moved the sum on, and the end passed through
	assertEquals(
		heard,
		["next 1", "next 3", "next 6", "done"],
		"each value should send the sum so far, then the end",
	);
});

Deno.test("scan never sends its initial value", () => {
	/** Where the fold starts, which must never reach a subscriber on its own. */
	const INITIAL = 100;

	// Given: a fold from INITIAL
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf(scan(receiver, { initial: INITIAL, step: sum }));

	// When: the stream ends before any value
	sender.close();

	// Then: only the end was heard
	assertEquals(
		heard,
		["closed by sender"],
		"an empty stream should send no accumulated value",
	);
});

Deno.test("each receiver scan returns folds from its initial on its own", () => {
	// Given: one fold, subscribed before a value, and a second fold built after it
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const early = heardOf(scan(receiver, { initial: 0, step: sum }));
	sender.send(5);
	const late = heardOf(scan(receiver, { initial: 0, step: sum }));

	// When: one more value flows
	sender.send(1);

	// Then: the late fold started from its initial, not from the early one's sum
	assertEquals(early, ["next 5", "next 6"], "the early fold should count both");

	assertEquals(late, ["next 1"], "the late fold should count only its own");
});

Deno.test("a step that throws ends the folded stream with Panicked", () => {
	/** The value the step throws on. */
	const POISON = 2;

	// Given: a quiet runtime and a step that throws on POISON
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<number>({ panics });
	const heard = heardOf(
		scan(receiver, {
			initial: 0,
			step: (total, n) => {
				if (n === POISON) throw new Error("bad value");
				return total + n;
			},
		}),
	);

	// When: three values flow
	for (const n of [1, POISON, 3]) {
		sender.send(n);
	}

	// Then: the fold ended at the bug
	assertEquals(
		heard,
		["next 1", "panicked Error: bad value"],
		"the folded stream should end with Panicked at the bug",
	);
});

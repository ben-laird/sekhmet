/**
 * The kernel: one node delivering signals to its observers, in order. The
 * node is internal and speaks mini signals, so this test reaches the mini
 * modules through namespace imports.
 */

import * as core from "@sekhmet/enum/core/mini";
import * as option from "@sekhmet/enum/option/mini";
import * as result from "@sekhmet/enum/result/mini";
import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";
import * as signals from "@/src/signal/mini/mod.ts";
import { Nun } from "./nun.ts";

/** A panic runtime whose hook records each panic's payload instead of logging it. */
function quietRuntime(): { panics: PanicRuntime; reported: unknown[] } {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => {
		reported.push(payload);
	});
	return { panics, reported };
}

/** Names a signal by its variant. */
function describe(signal: signals.Signal<unknown, unknown>): string {
	return core.unionKinds(signal);
}

Deno.test("a node delivers every signal to every observer, in order", () => {
	// Given: a node with two observers
	const node = new Nun<number, string>({ panics: quietRuntime().panics });
	const heard: string[] = [];
	node.observe((signal) => void heard.push(`a:${describe(signal)}`));
	node.observe((signal) => void heard.push(`b:${describe(signal)}`));

	// When: two values and a terminal are delivered
	node.deliver(signals.Next(1));
	node.deliver(signals.Next(2));
	node.deliver(signals.Done());

	// Then: each observer heard each signal, signal by signal
	assertEquals(
		heard,
		["a:Next", "b:Next", "a:Next", "b:Next", "a:Done", "b:Done"],
		"each observer should hear each signal, signal by signal",
	);
});

Deno.test("a delivery made while delivering is queued, not recursed into", () => {
	// Given: a node whose first observer delivers 2 when it hears 1
	const node = new Nun<number, string>({ panics: quietRuntime().panics });
	const heard: string[] = [];
	node.observe((signal) => {
		const value = signals.unwrapNextOr(signal, 0);
		heard.push(`a:${value}`);
		if (value === 1) {
			node.deliver(signals.Next(2));
		}
	});
	node.observe(
		(signal) => void heard.push(`b:${signals.unwrapNextOr(signal, 0)}`),
	);

	// When: 1 is delivered
	node.deliver(signals.Next(1));

	// Then: both heard 1 before either heard 2
	assertEquals(
		heard,
		["a:1", "b:1", "a:2", "b:2"],
		"both observers should hear 1 before either hears 2",
	);
});

Deno.test("nothing is delivered after a terminal, and later deliveries are refused with it", () => {
	// Given: a node closed by the sender
	const node = new Nun<number, string>({ panics: quietRuntime().panics });
	const heard: string[] = [];
	node.observe((signal) => void heard.push(describe(signal)));
	const first = node.deliver(signals.Closed({ by: "sender" }));

	// When: more signals arrive, another terminal among them
	const late = node.deliver(signals.Next(1));
	const again = node.deliver(signals.Failed("late"));

	// Then: only the terminal was heard, and both were refused with it
	assertEquals(heard, ["Closed"], "only the terminal should be heard");

	assertEquals(result.isOk(first), true, "the terminal should be delivered");

	assertEquals(
		result.isErr(late) && signals.closed(result.unwrapErr(late)),
		option.Some({ by: "sender" }),
		"a late value should be refused with the terminal",
	);

	assertEquals(
		result.isErr(again) && signals.closed(result.unwrapErr(again)),
		option.Some({ by: "sender" }),
		"a late terminal should be refused with the first one",
	);

	assertEquals(node.isClosed(), true, "the node should be closed");
});

Deno.test("an observer added after the terminal hears it at once", () => {
	// Given: a node that already finished
	const node = new Nun<number, string>({ panics: quietRuntime().panics });
	node.deliver(signals.Done());

	// When: an observer is added
	const heard: string[] = [];
	const detach = node.observe((signal) => void heard.push(describe(signal)));
	detach();

	// Then: it heard the terminal, and detaching is harmless
	assertEquals(
		heard,
		["Done"],
		"a late observer should hear the terminal at once",
	);
});

Deno.test("an observer detached during a delivery hears nothing more", () => {
	// Given: two observers, the first detaching the second
	const node = new Nun<number, string>({ panics: quietRuntime().panics });
	const heard: string[] = [];
	let detachSecond = (): void => {};
	node.observe(() => {
		detachSecond();
	});
	detachSecond = node.observe((signal) => void heard.push(describe(signal)));

	// When: a value is delivered
	node.deliver(signals.Next(1));

	// Then: the second never heard it
	assertEquals(heard, [], "a detached observer should hear nothing more");
});

Deno.test("an observer that throws is a reported panic and is detached; the rest still hear", () => {
	// Given: a quiet runtime and a throwing observer before a listening one
	const { panics, reported } = quietRuntime();
	const node = new Nun<number, string>({ panics });
	const heard: string[] = [];
	node.observe(() => {
		throw new Error("observer bug");
	});
	node.observe((signal) => void heard.push(describe(signal)));

	// When: two values are delivered
	node.deliver(signals.Next(1));
	node.deliver(signals.Next(2));

	// Then: the second observer heard both; the first threw once, was
	// reported once, and heard nothing after
	assertEquals(heard, ["Next", "Next"], "the other observer should hear both");

	assertEquals(reported.length, 1, "the throw should be reported once");
});

Deno.test("observing the same function twice is two observers", () => {
	// Given: one function observed twice
	const node = new Nun<number, string>({ panics: quietRuntime().panics });
	let count = 0;
	const observer = (): void => {
		count += 1;
	};
	const detach = node.observe(observer);
	node.observe(observer);

	// When: a value is delivered, one is detached, and another is delivered
	node.deliver(signals.Next(1));
	detach();
	node.deliver(signals.Next(2));

	// Then: it ran twice, then once
	assertEquals(count, 3, "the function should run twice, then once");
});

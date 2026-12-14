/**
 * The kernel: one node delivering signals to its observers, in order. The
 * node is internal and speaks mini signals, so this test reaches the mini
 * modules through namespace imports.
 */

import * as core from "@sekhmet/enum/core/mini";
import * as result from "@sekhmet/enum/result/mini";
import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic";
import * as outcome from "@sekhmet/panic/outcome/mini";
import { assertEquals } from "@std/assert";
import * as ending from "@/src/ending/mini/mod.ts";
import * as signals from "@/src/signal/mini/mod.ts";
import { Nun, type Watcher } from "./nun.ts";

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
	const node = new Nun<number, ending.Ending>({
		panics: quietRuntime().panics,
	});
	const heard: string[] = [];
	node.observe((signal) => void heard.push(`a:${describe(signal)}`));
	node.observe((signal) => void heard.push(`b:${describe(signal)}`));

	// When: two values and a end are delivered
	node.deliver(signals.Next(1));
	node.deliver(signals.Next(2));
	node.deliver(signals.Ended(outcome.Ok(ending.Done())));

	// Then: each observer heard each signal, signal by signal
	assertEquals(
		heard,
		["a:Next", "b:Next", "a:Next", "b:Next", "a:Ended", "b:Ended"],
		"each observer should hear each signal, signal by signal",
	);
});

Deno.test("a delivery made while delivering is queued, not recursed into", () => {
	// Given: a node whose first observer delivers 2 when it hears 1
	const node = new Nun<number, ending.Ending>({
		panics: quietRuntime().panics,
	});
	const heard: string[] = [];
	node.observe((signal) => {
		const value = signals.unwrapOr(signal, 0);
		heard.push(`a:${value}`);
		if (value === 1) {
			node.deliver(signals.Next(2));
		}
	});
	node.observe((signal) => void heard.push(`b:${signals.unwrapOr(signal, 0)}`));

	// When: 1 is delivered
	node.deliver(signals.Next(1));

	// Then: both heard 1 before either heard 2
	assertEquals(
		heard,
		["a:1", "b:1", "a:2", "b:2"],
		"both observers should hear 1 before either hears 2",
	);
});

Deno.test("nothing is delivered after the end, and later deliveries are refused with it", () => {
	// Given: a node closed by the sender
	const node = new Nun<number, ending.Ending>({
		panics: quietRuntime().panics,
	});
	const heard: string[] = [];
	node.observe((signal) => void heard.push(describe(signal)));
	const closedBySender = outcome.Ok(ending.Closed({ by: "sender" }));
	const first = node.deliver(signals.Ended(closedBySender));

	// When: more signals arrive, another end among them
	const late = node.deliver(signals.Next(1));
	const again = node.deliver(signals.Ended(outcome.Ok(ending.Done())));

	// Then: only the end was heard, and both were refused with it
	assertEquals(heard, ["Ended"], "only the end should be heard");

	assertEquals(result.isOk(first), true, "the end should be delivered");

	assertEquals(
		late,
		result.Err(closedBySender),
		"a late value should be refused with the end",
	);

	assertEquals(
		again,
		result.Err(closedBySender),
		"a late end should be refused with the first one",
	);
});

Deno.test("an observer added after the end hears it at once", () => {
	// Given: a node that already finished
	const node = new Nun<number, ending.Ending>({
		panics: quietRuntime().panics,
	});
	node.deliver(signals.Ended(outcome.Ok(ending.Done())));

	// When: an observer is added
	const heard: string[] = [];
	const detach = node.observe((signal) => void heard.push(describe(signal)));
	detach();

	// Then: it heard the end, and detaching is harmless
	assertEquals(heard, ["Ended"], "a late observer should hear the end at once");
});

Deno.test("an observer detached during a delivery hears nothing more", () => {
	// Given: two observers, the first detaching the second
	const node = new Nun<number, ending.Ending>({
		panics: quietRuntime().panics,
	});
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
	const node = new Nun<number, ending.Ending>({ panics });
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
	const node = new Nun<number, ending.Ending>({
		panics: quietRuntime().panics,
	});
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

/** Records a watcher's changes as `+count`, `-count` and `finished`. */
function watcherLog(): { log: string[]; watcher: Watcher } {
	const log: string[] = [];
	return {
		log,
		watcher: {
			joined: (count) => void log.push(`+${count}`),
			left: (count) => void log.push(`-${count}`),
			finished: () => void log.push("finished"),
		},
	};
}

Deno.test("a watcher hears each change once the delivery in progress has finished", () => {
	// Given: a watched node whose first observer detaches the second while
	// hearing a value
	const node = new Nun<number, ending.Ending>({
		panics: quietRuntime().panics,
	});
	const { log, watcher } = watcherLog();
	node.watch(watcher);
	let detachSecond = (): void => {};
	node.observe((signal) => {
		log.push(`first:${describe(signal)}`);
		detachSecond();
	});
	detachSecond = node.observe(() => void log.push("second"));

	// When: a value is delivered, then the stream ends
	node.deliver(signals.Next(1));
	node.deliver(signals.Ended(outcome.Ok(ending.Done())));

	// Then: the leave came after the delivery it happened in, and the end's
	// leaves came before finished
	assertEquals(
		log,
		["+1", "+2", "first:Next", "-1", "first:Ended", "-0", "finished"],
		"changes should follow the delivery they happened in",
	);
});

Deno.test("a replaying node greets each observer with its latest value, in mailbox order", () => {
	/** The value whose delivery adds the late observer. */
	const TRIGGER = 2;

	// Given: a replaying node, and an observer that, hearing 2, adds another
	// and delivers 3
	const node = new Nun<number, ending.Ending>({
		panics: quietRuntime().panics,
		latest: { value: 1 },
	});
	const heard: string[] = [];
	const numberIn = (signal: signals.Signal<number, ending.Ending>): number => {
		return signals.unwrapOr(signal, 0);
	};
	node.observe((signal) => {
		heard.push(`first:${numberIn(signal)}`);
		if (numberIn(signal) === TRIGGER) {
			node.observe((late) => void heard.push(`late:${numberIn(late)}`));
			node.deliver(signals.Next(3));
		}
	});

	// When: 2 is delivered
	node.deliver(signals.Next(TRIGGER));

	// Then: the late observer was greeted with 2, the latest when its turn
	// came, then heard 3
	assertEquals(
		heard,
		["first:1", "first:2", "late:2", "first:3", "late:3"],
		"a greeting should carry the latest value in its turn, never overtake",
	);
});

Deno.test("watching a node that finished hears finished at once", () => {
	// Given: a node whose stream ended
	const node = new Nun<number, ending.Ending>({
		panics: quietRuntime().panics,
	});
	node.deliver(signals.Ended(outcome.Ok(ending.Done())));
	const { log, watcher } = watcherLog();

	// When: it is watched
	node.watch(watcher);

	// Then: the watcher heard it finished, and nothing else
	assertEquals(log, ["finished"], "a finished node should say so at once");
});

Deno.test("a node hands the node it feeds a feed of closures, never itself", () => {
	// Given: a node, and an observer linked to a node it feeds, which records what it is handed
	const node = new Nun<number, ending.Ending>({
		panics: quietRuntime().panics,
	});
	const handed: unknown[] = [];
	const into = {
		...new Nun<number, ending.Ending>({ panics: quietRuntime().panics }).feed(),
		addSource: (source: unknown) => void handed.push(source),
	};

	// When: the observer attaches
	node.observeLink({ observer: () => {}, into });

	// Then: what it was handed is the node's frozen feed, with no way to deliver or observe
	assertEquals(handed, [node.feed()], "the node should hand over its feed");

	assertEquals(
		handed.map((source) => {
			return source instanceof Nun || !Object.isFrozen(source);
		}),
		[false],
		"the feed should be frozen, and never the node",
	);

	assertEquals(
		Reflect.ownKeys(node.feed()).sort(),
		["addSource", "place", "removeSource", "subject"],
		"a feed should hold only its four closures",
	);
});

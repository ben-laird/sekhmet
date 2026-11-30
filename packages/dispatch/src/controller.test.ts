/**
 * How a `DispatchController` dispatches: the first value wins, listeners
 * run in order (late ones at once), a throwing listener is a panic reported
 * through the controller's boundary, and what it hands out is main values.
 *
 * @module
 */

import { Option, Some } from "@sekhmet/enum/option";
import { Poll, Ready } from "@sekhmet/enum/poll";
import { definePanicRuntime, Panic, type PanicRuntime } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertThrows,
} from "@std/assert";
import { DispatchController } from "@/mod.ts";

/** A panic runtime whose reports the test can read. */
function recordingPanics(): {
	readonly panics: PanicRuntime;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => {
		reported.push(payload);
	});
	return { panics, reported };
}

/** A panic runtime whose hook throws, so every report is a double fault. */
function throwingHookPanics(): PanicRuntime {
	const panics = definePanicRuntime();
	panics.setHook(() => {
		throw new Error("hook bug");
	});
	return panics;
}

/** Why something ended: done, or cancelled by someone. */
type Cause =
	| { readonly kind: "done" }
	| { readonly kind: "cancelled"; readonly by: string };
// {}

Deno.test("a dispatch carries a typed value, and the first one wins", () => {
	// Given: a controller for a typed cause
	/** The cause dispatched first, which wins. */
	const CANCELLED: Cause = { kind: "cancelled", by: "user" };

	const { panics } = recordingPanics();
	const controller = new DispatchController<Cause>({ panics });

	// When: it's dispatched twice
	const first = controller.dispatch(CANCELLED);
	const second = controller.dispatch({ kind: "done" });

	// Then: each returns the value already there; the first value stays
	assert(
		first.isNone(),
		"the first dispatch should find nothing there, so return None",
	);

	assertEquals(
		second,
		Some(CANCELLED),
		"a later dispatch should return the first value",
	);

	assertEquals(
		controller.signal.poll(),
		Ready(CANCELLED),
		"the signal should hold the first value, not the later one",
	);
});

Deno.test("a listener added after the dispatch still runs (AbortSignal's would not)", () => {
	// Given: an AbortSignal that has already aborted
	/** The value both signals fire with. */
	const REASON = "gone";

	const abort = new AbortController();
	abort.abort(REASON);

	// Given: a dispatch signal that has already dispatched
	const { panics } = recordingPanics();
	const controller = new DispatchController<string>({ panics });
	controller.dispatch(REASON);

	let abortHeard = false;
	let dispatchHeard: string | undefined;

	// When: a listener is added to each afterwards
	abort.signal.addEventListener("abort", () => {
		abortHeard = true;
	});
	controller.signal.whenDispatched((reason) => {
		dispatchHeard = reason;
	});

	// Then: the AbortSignal listener never fires; the dispatch listener runs at once
	assert(
		!abortHeard,
		"an abort listener added after the abort should never fire",
	);

	assertEquals(
		dispatchHeard,
		REASON,
		"a dispatch listener added after the dispatch should run at once with its value",
	);
});

Deno.test("unsubscribing before the dispatch stops the listener", () => {
	// Given: two listeners, one unsubscribed
	const { panics } = recordingPanics();
	const controller = new DispatchController<number>({ panics });
	const heard: string[] = [];
	const stopA = controller.signal.whenDispatched(() => void heard.push("a"));
	controller.signal.whenDispatched(() => void heard.push("b"));
	const removed = stopA();

	// When: it dispatches
	controller.dispatch(1);

	// Then: only the subscribed one ran; unsubscribing afterwards reports false
	assert(removed, "unsubscribing a waiting listener should report true");

	assertEquals(heard, ["b"], "only the listener still subscribed should run");

	assertEquals(
		stopA(),
		false,
		"unsubscribing an already-removed listener should report false",
	);
});

Deno.test("a throwing listener is a reported panic; the others still run and dispatch doesn't throw", () => {
	// Given: three listeners, the middle one throwing
	/** What the throwing listener's error says. */
	const BUG = "listener bug";

	const { panics, reported } = recordingPanics();
	const controller = new DispatchController<string>({ panics });
	const heard: string[] = [];
	controller.signal.whenDispatched(() => void heard.push("first"));
	controller.signal.whenDispatched(() => {
		throw new Error(BUG);
	});
	controller.signal.whenDispatched(() => void heard.push("third"));

	// When: it dispatches
	const result = controller.dispatch("go");

	// Then: dispatch succeeded, and both other listeners ran
	assert(
		result.isNone(),
		"the dispatch should succeed despite a throwing listener",
	);

	assertEquals(
		heard,
		["first", "third"],
		"the listeners around the throwing one should still run, in order",
	);

	// Then: the throw reached the hook, once
	assertEquals(
		reported.length,
		1,
		"the throwing listener should be reported once",
	);

	assert(
		reported[0] instanceof Error && reported[0].message === BUG,
		"the report should carry the listener's own error",
	);
});

Deno.test("a throwing listener added after the dispatch is a reported panic too", () => {
	// Given: a controller that has already dispatched
	const { panics, reported } = recordingPanics();
	const controller = new DispatchController<string>({ panics });
	controller.dispatch("go");

	// When: a throwing listener is added
	const stop = controller.signal.whenDispatched(() => {
		throw new Error("late bug");
	});

	// Then: it ran at once inside the boundary, and there's nothing to unsubscribe
	assertEquals(
		reported.length,
		1,
		"a late throwing listener should run at once and be reported once",
	);

	assertEquals(
		stop(),
		false,
		"a listener that already ran should leave nothing to unsubscribe",
	);
});

Deno.test("a listener added while dispatching runs after the ones already waiting", () => {
	// Given: a listener that adds another when it runs, then a second listener
	/** The dispatched value. */
	const VALUE = "x";

	const { panics } = recordingPanics();
	const controller = new DispatchController<string>({ panics });
	const heard: string[] = [];
	controller.signal.whenDispatched((v) => {
		heard.push(`outer ${v}`);
		controller.signal.whenDispatched((w) => void heard.push(`inner ${w}`));
	});
	controller.signal.whenDispatched((v) => void heard.push(`second ${v}`));

	// When: it dispatches
	controller.dispatch(VALUE);

	// Then: the late listener heard it, in order, after the one already waiting
	assertEquals(
		heard,
		[`outer ${VALUE}`, `second ${VALUE}`, `inner ${VALUE}`],
		"a listener added mid-dispatch should run in the same dispatch, after those already waiting",
	);
});

Deno.test("a listener can unsubscribe a later one mid-dispatch, which then never runs", () => {
	// Given: a first listener that unsubscribes the second when it runs
	const { panics } = recordingPanics();
	const controller = new DispatchController<string>({ panics });
	const heard: string[] = [];
	const removed: boolean[] = [];
	controller.signal.whenDispatched(() => {
		heard.push("first");
		removed.push(stopSecond());
	});
	const stopSecond = controller.signal.whenDispatched(() => {
		heard.push("second");
	});
	controller.signal.whenDispatched(() => void heard.push("third"));

	// When: it dispatches
	controller.dispatch("x");

	// Then: the second was removed before its turn, and the rest still ran
	assertEquals(
		heard,
		["first", "third"],
		"a listener unsubscribed mid-dispatch should not run, and the rest should",
	);

	assertEquals(
		removed,
		[true],
		"unsubscribing a listener still waiting mid-dispatch should report true",
	);
});

Deno.test("a listener that dispatches again mid-dispatch gets the first value back", () => {
	// Given: a listener that dispatches a second value while the first drains
	/** The value dispatched first, which wins. */
	const FIRST = "first";

	const { panics } = recordingPanics();
	const controller = new DispatchController<string>({ panics });
	const again: unknown[] = [];
	controller.signal.whenDispatched(() => {
		again.push(controller.dispatch("second"));
	});

	// When: it dispatches
	controller.dispatch(FIRST);

	// Then: the re-entrant dispatch changed nothing and returned the first value
	assertEquals(
		again,
		[Some(FIRST)],
		"a re-entrant dispatch should return the first value",
	);

	assertEquals(
		controller.signal.poll(),
		Ready(FIRST),
		"a re-entrant dispatch should not replace the first value",
	);
});

Deno.test("a throwing panic hook (a double fault) propagates, but the dispatch still completes", () => {
	// Given: a runtime whose hook throws
	/** The value dispatched, which stays. */
	const VALUE = "go";

	const panics = throwingHookPanics();

	// Given: a throwing listener between two others
	const controller = new DispatchController<string>({ panics });
	const heard: string[] = [];
	controller.signal.whenDispatched(() => void heard.push("first"));
	controller.signal.whenDispatched(() => {
		throw new Error("listener bug");
	});
	controller.signal.whenDispatched(() => void heard.push("third"));

	// When: it dispatches, then a listener is added afterwards
	const thrown = assertThrows(
		() => controller.dispatch(VALUE),
		"a double fault should reach the dispatch's caller",
	);
	controller.signal.whenDispatched(() => void heard.push("late"));

	// Then: the double fault reached the caller as a panic
	assertInstanceOf(thrown, Panic, "a double fault should be thrown as a Panic");

	// Then: yet every listener ran and the queue drained
	assertEquals(
		heard,
		["first", "third", "late"],
		"every listener should run despite the double fault, and a late one at once",
	);

	assertEquals(
		controller.signal.poll(),
		Ready(VALUE),
		"the signal should be dispatched despite the double fault",
	);

	assertEquals(
		controller.dispatch("next"),
		Some(VALUE),
		"a later dispatch should find the value the double-faulting one left",
	);
});

Deno.test("a controller hands out main values, so they chain", () => {
	// Given: a controller
	/** The value dispatched first, which wins. */
	const FIRST = "first";

	const { panics } = recordingPanics();
	const controller = new DispatchController<string>({ panics });

	// When: it dispatches twice and its signal is polled
	const first = controller.dispatch(FIRST);
	const second = controller.dispatch("second");
	const polled = controller.signal.poll();

	// Then: each is a main value, read with methods
	assertInstanceOf(first, Option, "dispatch should return a main Option");

	assertInstanceOf(
		second,
		Option,
		"a later dispatch should return a main Option",
	);

	assertInstanceOf(polled, Poll, "poll should return a main Poll");

	assertEquals(
		second.unwrapOr("none"),
		FIRST,
		"the main Option should read with its own methods",
	);

	assertEquals(
		polled.expectReady("dispatched"),
		FIRST,
		"the main Poll should read with its own methods",
	);
});

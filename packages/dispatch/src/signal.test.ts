/**
 * How a `DispatchSignal` is read, derived and bridged: `map` (run once, and
 * poisoned by a throw), `zip` and `any`, which hold a source's subscription
 * only while someone listens; `Unsubscribe`; the `dispatched` and `never`
 * statics; and the bridges to `AbortSignal` and `Vow`, all handing out main
 * values.
 *
 * @module
 */

import { Pending, Poll, Ready } from "@sekhmet/enum/poll";
import { type Issue, readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic, type PanicRuntime } from "@sekhmet/panic";
import { Vow } from "@sekhmet/vow";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertThrows,
} from "@std/assert";
import { DispatchController, DispatchSignal } from "@/mod.ts";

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

/**
 * A panic's cause read as an issue, by shape, or `undefined` when it isn't
 * a `Panic` with one.
 *
 * @param thrown What was thrown or reported
 * @returns The cause issue, or `undefined`
 */
function causeIssue(thrown: unknown): Issue<unknown> | undefined {
	if (!(thrown instanceof Panic)) return undefined;

	return readIssue(thrown.cause);
}

/**
 * The first throw a poison issue holds, its value's `cause`.
 *
 * @param poison The poison issue
 * @returns Its value's `cause`, or `undefined` if the value has none
 */
function firstThrow(poison: Issue<unknown>): unknown {
	const info = poison.value();
	if (typeof info !== "object" || info === null) return undefined;

	return Reflect.get(info, "cause");
}

/** A platform AbortSignal that counts its live abort listeners, and aborts it. */
function countingAbortSignal(): {
	readonly signal: AbortSignal;
	readonly abort: (reason: unknown) => void;
	readonly live: () => number;
} {
	const controller = new AbortController();
	const { signal } = controller;
	const listeners = new Set<unknown>();
	const once = new Set<unknown>();
	const add = signal.addEventListener.bind(signal);
	const remove = signal.removeEventListener.bind(signal);
	// The platform drops `once` listeners as the abort fires; count that too.
	add("abort", () => {
		for (const listener of once) {
			listeners.delete(listener);
		}
		once.clear();
	});
	signal.addEventListener = (
		type: string,
		listener: EventListenerOrEventListenerObject,
		options?: boolean | AddEventListenerOptions,
	): void => {
		listeners.add(listener);
		if (typeof options === "object" && options.once === true) {
			once.add(listener);
		}
		add(type, listener, options);
	};
	signal.removeEventListener = (
		type: string,
		listener: EventListenerOrEventListenerObject,
		options?: boolean | EventListenerOptions,
	): void => {
		listeners.delete(listener);
		remove(type, listener, options);
	};
	return {
		signal,
		abort: (reason) => {
			controller.abort(reason);
		},
		live: () => listeners.size,
	};
}

Deno.test("map and zip derive new signals", () => {
	// Given: two signals
	/** The host the first signal dispatches. */
	const HOST = "localhost";

	/** The port the second signal dispatches. */
	const PORT = 8080;

	/** The URL derived from {@linkcode HOST} and {@linkcode PORT}. */
	const URL = `http://${HOST}:${PORT}`;

	const { panics } = recordingPanics();
	const port = new DispatchController<number>({ panics });
	const host = new DispatchController<string>({ panics });

	// Given: a signal derived from both, with a listener
	const url = host.signal.zip(port.signal).map(([h, p]) => `http://${h}:${p}`);
	let heard: string | undefined;
	url.whenDispatched((value) => {
		heard = value;
	});

	// When: one dispatches, then the other
	host.dispatch(HOST);
	const halfway = url.poll();
	port.dispatch(PORT);

	// Then: the derived signal waits for both
	assert(
		halfway.isPending(),
		"a zip should still be pending while only one source has dispatched",
	);

	assertEquals(
		url.poll(),
		Ready(URL),
		"the derived signal should be ready with the mapped pair once both dispatch",
	);

	assertEquals(
		heard,
		URL,
		"the derived signal's listener should hear the mapped pair",
	);
});

Deno.test("map runs its mapping once, however many readers it has", () => {
	// Given: a mapped signal that counts its calls, with two listeners
	/** The dispatched value. */
	const VALUE = 21;

	/** What the mapping makes of {@linkcode VALUE}. */
	const DOUBLED = 42;

	const { panics } = recordingPanics();
	const controller = new DispatchController<number>({ panics });
	let calls = 0;
	const doubled = controller.signal.map((n) => {
		calls += 1;
		return n * 2;
	});
	doubled.whenDispatched(() => {});
	doubled.whenDispatched(() => {});

	// When: it dispatches and is polled twice
	controller.dispatch(VALUE);
	const polls = [doubled.poll(), doubled.poll()];

	// Then: the mapping ran once
	assertEquals(
		calls,
		1,
		"the mapping should run once for two listeners and two polls",
	);

	assertEquals(
		polls,
		[Ready(DOUBLED), Ready(DOUBLED)],
		"every poll should read the one mapped value",
	);
});

Deno.test("a throwing mapping poisons map: it runs once, and every later read is a poison panic", () => {
	// Given: a mapped signal whose mapping throws
	/** The code of the issue that causes every later read's panic. */
	const POISONED_CODE = "dispatch/Poisoned";

	/** The name of the panic every later read of a poisoned signal throws. */
	const POISONED_NAME = `Panic (${POISONED_CODE})`;

	const { panics, reported } = recordingPanics();
	const controller = new DispatchController<number>({ panics });
	const payload = new Error("mapping bug");
	let runs = 0;
	const mapped = controller.signal.map((): number => {
		runs += 1;
		throw payload;
	});

	// Given: two listeners on it
	const heard: number[] = [];
	mapped.whenDispatched((value) => void heard.push(value));
	mapped.whenDispatched((value) => void heard.push(value));

	// When: it dispatches, then the mapped signal is polled
	controller.dispatch(1);
	const polled = assertThrows(
		() => mapped.poll(),
		"polling a poisoned mapped signal should throw",
	);

	// Then: the mapping ran once, and no listener heard a value
	assertEquals(runs, 1, "a throwing mapping should run once, never again");

	assertEquals(
		heard,
		[],
		"no listener of a poisoned mapped signal should hear a value",
	);

	// Then: the first listener's boundary reported its throw, the second a poison panic
	assertEquals(
		reported.length,
		2,
		"each listener's boundary should report once",
	);

	assert(
		reported[0] instanceof Panic && reported[0].cause === payload,
		"the first listener's boundary should report the mapping's own throw, wrapped",
	);
	const poison = reported[1];

	assert(
		poison instanceof Panic && poison.name === POISONED_NAME,
		"the second listener's boundary should report a poison panic",
	);

	const reportedIssue = causeIssue(poison);

	assert(
		reportedIssue !== undefined,
		"the reported poison panic's cause should be an issue",
	);

	assertEquals(
		reportedIssue.code(),
		POISONED_CODE,
		"the reported poison panic's issue should be a dispatch/Poisoned one",
	);

	assert(
		firstThrow(reportedIssue) === payload,
		"the reported poison panic's issue should hold the mapping's throw",
	);

	// Then: poll threw a poison panic of its own to its caller
	const polledIssue = causeIssue(polled);

	assert(
		polledIssue !== undefined && firstThrow(polledIssue) === payload,
		"poll should throw a poison panic whose issue holds the mapping's throw",
	);

	assert(
		polled !== poison,
		"poll's poison panic should be its own, not the one a listener reported",
	);
});

Deno.test("a derived signal holds a source's subscription only while it has listeners", () => {
	// Given: two long-lived platform sources
	const { panics } = recordingPanics();
	const source = countingAbortSignal();
	const other = countingAbortSignal();
	const first = DispatchSignal.fromAbortSignal({
		signal: source.signal,
		panics,
	});
	const second = DispatchSignal.fromAbortSignal({
		signal: other.signal,
		panics,
	});

	// Given: signals derived from them
	const mapped = first.map(String);
	const zipped = first.zip(second);
	const either = DispatchSignal.any([first, second]);

	// When: the derived signals are polled, then listened to, then let go
	mapped.poll();
	zipped.poll();
	either.poll();
	const idle = source.live();
	const stops = [
		mapped.whenDispatched(() => {}),
		either.whenDispatched(() => {}),
	];
	const listening = source.live();
	for (const stop of stops) {
		stop();
	}

	// Then: the platform signal holds listeners only while someone listens downstream
	assertEquals(
		idle,
		0,
		"polling a derived signal should leave no listener on its source",
	);

	assertEquals(
		listening,
		2,
		"each listened-to derived signal should hold one listener on the source",
	);

	assertEquals(
		source.live(),
		0,
		"letting go of every downstream listener should release the source",
	);

	assertEquals(
		other.live(),
		0,
		"the other source should hold no listener once everyone has let go",
	);
});

Deno.test("zip holds only its first source until it fires, then only its second", () => {
	// Given: a zip of two platform sources, with a listener
	const { panics } = recordingPanics();
	const source = countingAbortSignal();
	const other = countingAbortSignal();
	const zipped = DispatchSignal.fromAbortSignal({
		signal: source.signal,
		panics,
	}).zip(
		DispatchSignal.fromAbortSignal({
			signal: other.signal,
			panics,
		}),
	);
	const stop = zipped.whenDispatched(() => {});
	const beforeFirst = [source.live(), other.live()];

	// When: the first source fires, then the listener is let go
	source.abort("a");
	const afterFirst = [source.live(), other.live()];
	const removed = stop();

	// Then: it held A alone, then B alone, then nothing
	assertEquals(
		beforeFirst,
		[1, 0],
		"a zip should hold only its first source until that fires",
	);

	assertEquals(
		afterFirst,
		[0, 1],
		"once the first source fires, a zip should hold only its second",
	);

	assert(removed, "letting go of a waiting zip listener should report true");

	assertEquals(
		[source.live(), other.live()],
		[0, 0],
		"a zip with no listener should hold neither source",
	);
});

Deno.test("toAbortSignal on a signal that has already dispatched aborts at once", () => {
	// Given: a signal that has already dispatched
	/** The dispatched value, which becomes the abort reason. */
	const REASON = "gone";

	const { panics } = recordingPanics();
	const controller = new DispatchController<string>({ panics });
	controller.dispatch(REASON);

	// When: it's converted
	const platform = controller.signal.toAbortSignal();

	// Then: the platform signal is already aborted with the value
	assert(
		platform.aborted,
		"a platform signal of a dispatched signal should already be aborted",
	);

	assertEquals(
		platform.reason,
		REASON,
		"the platform signal's reason should be the dispatched value",
	);
});

Deno.test("a DispatchSignal can't be built without a controller", () => {
	// Given: no token (only the package holds it)
	/** The code of the issue that causes the illegal constructor panic. */
	const ILLEGAL_CONSTRUCTOR_CODE = "dispatch/IllegalConstructor";

	/** The panic's message, as `new AbortSignal()`'s says what went wrong. */
	const ILLEGAL_CONSTRUCTOR_MESSAGE =
		"Illegal constructor: get a DispatchSignal from a DispatchController";

	/** The issue's message: the stable sentence behind the panic. */
	const ILLEGAL_CONSTRUCTOR_ISSUE_MESSAGE =
		"A DispatchSignal is built only by its package.";

	const forged = Symbol("DispatchSignal");

	// When: someone builds one anyway, bypassing the types
	const attempt = (): unknown => {
		return new DispatchSignal({
			// @ts-expect-error: the token's type is unexported, so no outside value fits
			token: forged,
			source: {
				poll: () => Pending(),
				listen: () => () => false,
			},
		});
	};

	// Then: it panics, as new AbortSignal() throws
	const thrown = assertThrows(
		attempt,
		Panic,
		ILLEGAL_CONSTRUCTOR_MESSAGE,
		"building a DispatchSignal without the package's token should panic",
	);

	assertEquals(
		thrown.name,
		`Panic (${ILLEGAL_CONSTRUCTOR_CODE})`,
		"the panic's name should say that the constructor is not for use",
	);

	// Then: its cause is an issue of that code, with no facts to hold
	const cause = causeIssue(thrown);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		cause.code(),
		ILLEGAL_CONSTRUCTOR_CODE,
		"the issue's code should say that the constructor is not for use",
	);

	assertEquals(
		cause.message(),
		ILLEGAL_CONSTRUCTOR_ISSUE_MESSAGE,
		"the issue's message should say where a signal comes from",
	);

	assertEquals(
		cause.value(),
		undefined,
		"the issue should hold no value, since no fact explains the mistake",
	);
});

Deno.test("a DispatchSignal built with hostile options still panics as an illegal constructor", () => {
	// Given: options whose every read throws, as a Proxy can
	/** The name of the panic the constructor throws without the token. */
	const ILLEGAL_CONSTRUCTOR_NAME = "Panic (dispatch/IllegalConstructor)";

	const hostile = new Proxy(
		{},
		{
			get: () => {
				throw new Error("hostile get");
			},
		},
	);

	// When: someone builds a signal with them
	const attempt = (): unknown => {
		// @ts-expect-error: no outside value fits the options' token
		return new DispatchSignal(hostile);
	};

	// Then: it panics as an illegal constructor, not with the Proxy's Error
	const thrown = assertThrows(
		attempt,
		Panic,
		undefined,
		"building a DispatchSignal with hostile options should panic",
	);

	assertEquals(
		thrown.name,
		ILLEGAL_CONSTRUCTOR_NAME,
		"the panic should be the illegal constructor panic",
	);
});

Deno.test("a DispatchSignal can't be built with no argument either", () => {
	// Given: a caller with no types

	// When: it builds a signal with no argument
	const attempt = (): unknown => {
		// @ts-expect-error: the constructor's options are required
		return new DispatchSignal();
	};

	// Then: it panics the same way, not with the engine's own TypeError
	assertThrows(
		attempt,
		Panic,
		"Illegal constructor",
		"building a DispatchSignal with no argument should panic",
	);
});

Deno.test("a boundary reports an illegal DispatchSignal once, as the panic it is", () => {
	// Given: an inner and an outer boundary of one runtime
	const { panics, reported } = recordingPanics();

	// When: building a signal without a controller panics through both
	const caught = panics.catchUnwind(() => {
		const inner = panics.catchUnwind(() => {
			// @ts-expect-error: the constructor's options are required
			return new DispatchSignal();
		});

		return inner.value().unwrap().unwrap();
	});

	// Then: the outer boundary holds that panic, not a wrapper of it
	const payload = caught.value().unwrap().unwrapPanicked();

	assertInstanceOf(payload, Panic, "the payload should be a Panic");

	assertEquals(
		payload.name,
		"Panic (dispatch/IllegalConstructor)",
		"the payload should be the panic itself, not a Panic (Foreign)",
	);

	// Then: it was reported once
	assertEquals(
		reported,
		[payload],
		"a panic that crosses two boundaries of one runtime should be reported once",
	);
});

Deno.test("any dispatches with the first source and lets go of the rest", () => {
	// Given: three sources combined with any, with a listener
	/** The value of the source that dispatches first. */
	const FIRST = "user pressed stop";

	const { panics } = recordingPanics();
	const timeout = new DispatchController<string>({ panics });
	const user = new DispatchController<string>({ panics });
	const shutdown = new DispatchController<string>({ panics });
	const stop = DispatchSignal.any([
		timeout.signal,
		user.signal,
		shutdown.signal,
	]);
	const heard: string[] = [];
	stop.whenDispatched((reason) => void heard.push(reason));

	// When: the user source fires first, then another
	user.dispatch(FIRST);
	timeout.dispatch("timed out");

	// Then: the first one decided it, once
	assertEquals(
		stop.poll(),
		Ready(FIRST),
		"any should be ready with the first source to dispatch",
	);

	assertEquals(
		heard,
		[FIRST],
		"any's listener should hear only the first dispatch, once",
	);

	// Then: an any of no sources never dispatches
	assert(
		DispatchSignal.any<string>([]).poll().isPending(),
		"any of no signals should stay pending",
	);
});

Deno.test("an Unsubscribe reports true only the first time it removes a waiting listener", () => {
	// Given: a waiting listener on any and on zip
	const { panics } = recordingPanics();
	const a = new DispatchController<string>({ panics });
	const b = new DispatchController<number>({ panics });
	const heard: string[] = [];
	const waiting = {
		any: DispatchSignal.any([a.signal]).whenDispatched(() => {
			heard.push("any");
		}),
		zip: a.signal.zip(b.signal).whenDispatched(() => {
			heard.push("zip");
		}),
	};

	// Given: listeners on dispatched and never, which hold nothing
	const holdingNothing = {
		dispatched: DispatchSignal.dispatched({ value: "done" }).whenDispatched(
			() => {},
		),
		never: DispatchSignal.never<string>().whenDispatched(() => {}),
	};
	const stops = { ...waiting, ...holdingNothing };

	// When: each is unsubscribed twice, then the sources dispatch
	const first = Object.values(stops).map((stop) => stop());
	const second = Object.values(stops).map((stop) => stop());
	a.dispatch("a");
	b.dispatch(1);

	// Then: only the waiting ones were removed, once, and neither ran
	assertEquals(
		first,
		[true, true, false, false],
		"the first unsubscribe should report true only for the waiting listeners",
	);

	assertEquals(
		second,
		[false, false, false, false],
		"a second unsubscribe should report false for every listener",
	);

	assertEquals(heard, [], "an unsubscribed listener should never run");
});

Deno.test("any's Unsubscribe reports false once its listener has run", () => {
	// Given: a listener on any
	const { panics } = recordingPanics();
	const a = new DispatchController<string>({ panics });
	const stop = DispatchSignal.any([a.signal]).whenDispatched(() => {});

	// When: its source dispatches
	a.dispatch("a");

	// Then: there's nothing left to remove
	assertEquals(
		stop(),
		false,
		"unsubscribing a listener that has run should report false",
	);
});

Deno.test("any decides the earliest Ready source even when a listener dispatches another first", () => {
	// Given: two sources, with an earlier listener on a that dispatches b
	/** The value of the earlier source, which wins. */
	const A = "a";

	const { panics } = recordingPanics();
	const a = new DispatchController<string>({ panics });
	const b = new DispatchController<string>({ panics });
	a.signal.whenDispatched(() => {
		b.dispatch("b");
	});

	// Given: any([a, b]) with a listener
	const either = DispatchSignal.any([a.signal, b.signal]);
	const heard: string[] = [];
	either.whenDispatched((value) => void heard.push(value));

	// When: a dispatches, and its first listener dispatches b inside that dispatch
	a.dispatch(A);

	// Then: b's listener fired first, but a was Ready and earlier in the array, so a won
	assertEquals(
		heard,
		[A],
		"any should decide the earliest Ready source, not the first to fire its listener",
	);

	assertEquals(
		either.poll(),
		Ready(A),
		"any should stay ready with the earliest Ready source",
	);
});

Deno.test("any, read after its sources dispatched, picks the earliest in order", () => {
	// Given: two sources that have both dispatched, the later one first
	/** The value of the earlier source in the array, which wins. */
	const A = "a";

	const { panics } = recordingPanics();
	const a = new DispatchController<string>({ panics });
	const b = new DispatchController<string>({ panics });
	b.dispatch("b");
	a.dispatch(A);
	const either = DispatchSignal.any([a.signal, b.signal]);

	// When: a listener is added
	const heard: string[] = [];
	const stop = either.whenDispatched((value) => void heard.push(value));

	// Then: the earliest in the list won, the listener ran at once, and nothing is held
	assertEquals(
		either.poll(),
		Ready(A),
		"any should pick the earliest source in the array when both are Ready",
	);

	assertEquals(
		heard,
		[A],
		"a listener added after the sources dispatched should run at once",
	);

	assertEquals(
		stop(),
		false,
		"a listener that ran at once should leave nothing to unsubscribe",
	);
});

Deno.test("it bridges to AbortSignal both ways, for fetch and friends", async () => {
	// Given: a dispatch signal, converted for fetch
	/** The value the dispatch signal fires with. */
	const CANCELLED = "user cancelled";

	/** The reason the platform signal aborts with. */
	const CLOSED = "socket closed";

	const { panics } = recordingPanics();
	const cancel = new DispatchController<string>({ panics });
	const forFetch = cancel.signal.toAbortSignal();

	// Given: a platform AbortController, read as a dispatch signal
	const platform = new AbortController();
	const fromPlatform = DispatchSignal.fromAbortSignal({
		signal: platform.signal,
		panics,
	});
	const heard = fromPlatform.wait();

	// When: each side fires
	cancel.dispatch(CANCELLED);
	platform.abort(CLOSED);

	// Then: the AbortSignal aborted with the typed value
	assert(
		forFetch.aborted,
		"the converted AbortSignal should abort when the dispatch fires",
	);

	assertEquals(
		forFetch.reason,
		CANCELLED,
		"the converted AbortSignal's reason should be the dispatched value",
	);

	// Then: the dispatch carries the abort reason
	assertEquals(
		await heard,
		CLOSED,
		"waiting on a signal of a platform abort should resolve with its reason",
	);

	assertEquals(
		fromPlatform.poll(),
		Ready(CLOSED),
		"a signal of a platform abort should be ready with its reason",
	);
});

Deno.test("a throwing listener on an aborted platform signal is a reported panic", () => {
	// Given: a dispatch signal over a platform signal, with a throwing listener
	const bug = new Error("listener bug");
	const { panics, reported } = recordingPanics();
	const platform = new AbortController();
	const fromPlatform = DispatchSignal.fromAbortSignal({
		signal: platform.signal,
		panics,
	});
	fromPlatform.whenDispatched(() => {
		throw bug;
	});

	// When: the platform signal aborts
	platform.abort("closed");

	// Then: the throw reached the hook instead of the platform's event dispatch
	assertEquals(
		reported.length,
		1,
		"the throwing listener should be reported once",
	);

	assert(
		reported[0] instanceof Panic && reported[0].cause === bug,
		"the report should be a Panic caused by the listener's own error",
	);
});

Deno.test("toVow makes a new Vow, settled synchronously", () => {
	// Given: a signal and two vows of it
	const { panics } = recordingPanics();
	const controller = new DispatchController<number>({ panics });
	const first = controller.signal.toVow();
	const second = controller.signal.toVow();

	// When: it dispatches
	controller.dispatch(42);

	// Then: each call made its own vow, and both resolved with no microtask in between
	assert(first !== second, "each toVow call should make a new Vow");

	assert(
		first.isResolved() && second.isResolved(),
		"both vows should resolve inside the dispatch, with no microtask in between",
	);
});

Deno.test("dispatched runs a listener in the caller's call, so its throw propagates", async (t) => {
	await t.step("to the whenDispatched caller", () => {
		// Given: an already-dispatched signal and a listener that throws
		const done = DispatchSignal.dispatched({ value: "done" });
		const bug = new Error("listener bug");

		// When: the listener is added
		const thrown = assertThrows(() => {
			done.whenDispatched(() => {
				throw bug;
			});
		}, "a dispatched signal's throwing listener should throw to the caller adding it");

		// Then: the throw reached the caller unchanged
		assert(
			thrown === bug,
			"the caller should get the listener's throw unchanged",
		);
	});

	await t.step(
		"to the root boundary when reached through a later dispatch",
		() => {
			// Given: a controller's signal zipped with a dispatched one, and a throwing listener
			const { panics, reported } = recordingPanics();
			const start = new DispatchController<string>({ panics });
			const bug = new Panic({ message: "listener bug", cause: null });
			start.signal
				.zip(DispatchSignal.dispatched({ value: 1 }))
				.whenDispatched(() => {
					throw bug;
				});
			// {}

			// When: the controller dispatches later
			start.dispatch("go");

			// Then: the controller's boundary reported the throw, once
			assertEquals(
				reported,
				[bug],
				"the root controller's boundary should report the listener's throw once",
			);
		},
	);
});

Deno.test("dispatched and never are signals with no controller", () => {
	// Given: one of each
	/** The value the dispatched signal holds. */
	const DONE = "done";

	const done = DispatchSignal.dispatched({ value: DONE });
	const forever = DispatchSignal.never<string>();

	// When: each is polled
	const polled = [done.poll(), forever.poll()];

	// Then: one is ready, the other pending
	assertEquals(
		polled[0]?.expectReady("dispatched is ready"),
		DONE,
		"a dispatched signal should be ready with its value",
	);

	assert(polled[1]?.isPending(), "a never signal should be pending");
});

Deno.test("an async listener is a compile error", () => {
	// Given: a signal
	/** The dispatched value. */
	const VALUE = "x";

	const { panics } = recordingPanics();
	const controller = new DispatchController<string>({ panics });
	const heard: string[] = [];

	// When: a synchronous listener and an async one are added
	controller.signal.whenDispatched((value) => {
		heard.push(value);
	});
	const stop = controller.signal.whenDispatched(
		// @ts-expect-error: a listener returns undefined, never a promise
		async (value: string): Promise<void> => {
			await Promise.resolve();
			heard.push(`async ${value}`);
		},
	);
	// Removed before the dispatch: this test's claim is the compile error alone.
	stop();
	controller.dispatch(VALUE);

	// Then: only the synchronous one type-checks (the async one was removed before it could run)
	assertEquals(heard, [VALUE], "only the synchronous listener should run");
});

Deno.test("DispatchSignal is covariant", () => {
	// Given: a signal of a narrow type
	const { panics } = recordingPanics();
	const narrow: DispatchSignal<"done" | "cancelled"> = new DispatchController<
		"done" | "cancelled"
	>({ panics }).signal;

	// When: it's used where a wider signal is expected
	const wide: DispatchSignal<string> = narrow;

	// Then: it type-checks (and the reverse would not)
	// @ts-expect-error: a DispatchSignal<string> is not a DispatchSignal<"done" | "cancelled">
	const back: DispatchSignal<"done" | "cancelled"> = wide;

	assert(back === narrow, "widening should keep the same signal");
});

Deno.test("every signal polls a main Poll, and toVow hands out a main Vow", () => {
	// Given: a dispatched controller
	/** The dispatched value. */
	const VALUE = 1;

	const { panics } = recordingPanics();
	const controller = new DispatchController<number>({ panics });
	controller.dispatch(VALUE);

	// Given: each kind of signal
	const platform = new AbortController();
	const signals: readonly DispatchSignal<unknown>[] = [
		controller.signal,
		controller.signal.map((n) => n + 1),
		controller.signal.zip(controller.signal),
		DispatchSignal.any([controller.signal]),
		DispatchSignal.dispatched({ value: "done" }),
		DispatchSignal.never(),
		DispatchSignal.fromAbortSignal({ signal: platform.signal, panics }),
	];

	// When: each is polled, and the controller's signal is turned into a vow
	const polls = signals.map((signal) => signal.poll());
	const vow = controller.signal.toVow();

	// Then: every value is the main class, so it chains
	for (const polled of polls) {
		assertInstanceOf(polled, Poll, "every signal should poll a main Poll");
	}

	assertInstanceOf(vow, Vow, "toVow should hand out a main Vow");

	assertEquals(
		vow.poll().expectReady("dispatched"),
		VALUE,
		"the main Vow should read with its own methods",
	);
});

/**
 * A panic runtime is the caller's, and nun hands it nothing it can reuse:
 * each function nun passes to `catchUnwind` runs nun's work once and
 * returns `undefined`, so a runtime that keeps those functions can't replay
 * a delivery, read an operator's handlers to inject a signal, or start an
 * operator again (#357, nun R32).
 *
 * Exercises `@sekhmet/nun`'s `channel`, `subscribe`, `map`, `filter`,
 * `operator` and a sender's `preprocess`, built over a wrapper runtime
 * that keeps everything it is handed.
 */

import { channel } from "@sekhmet/nun/channel";
import { operator } from "@sekhmet/nun/receiver";
import { definePanicRuntime, type PanicBoundary } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** The value the test sends, once. */
const SENT = 2;

/**
 * A runtime that wraps a real one and keeps every function it is handed,
 * and what each returned, as a hostile one would.
 */
function keepingRuntime(): {
	readonly panics: PanicBoundary;
	readonly handed: (() => unknown)[];
	readonly returned: unknown[];
} {
	const real = definePanicRuntime();
	real.setHook(() => {});
	const handed: (() => unknown)[] = [];
	const returned: unknown[] = [];
	return {
		panics: {
			catchUnwind: (fn) => {
				handed.push(fn);
				return real.catchUnwind(() => {
					const value = fn();
					returned.push(value);
					return value;
				});
			},
			resumeUnwind: real.resumeUnwind,
		},
		handed,
		returned,
	};
}

/** Calls every function in `fns` again, as a runtime replaying them would. */
function replay(fns: readonly (() => unknown)[]): unknown[] {
	return fns.map((fn) => fn());
}

Deno.test("a runtime that replays what nun handed it delivers nothing again", () => {
	// Given: a filter over a channel built on a runtime that keeps what it is handed
	const runtime = keepingRuntime();
	const { sender, receiver } = channel<number>({ panics: runtime.panics });
	const heard: number[] = [];
	receiver
		.filter((n) => n % 2 === 0)
		.subscribe((signal) => {
			signal.inspect((n) => void heard.push(n));
		});
	const before = runtime.handed.length;
	sender.send(SENT);

	// When: the runtime calls every function it was handed during the send again
	const replayed = replay(runtime.handed.slice(before));

	// Then: the subscriber heard the value once, and every replay ran nothing
	assertEquals(heard, [SENT], "the subscriber should hear the one send once");

	assertEquals(
		replayed.filter((value) => value !== undefined),
		[],
		"a replayed function should return nothing",
	);
});

Deno.test("a runtime can't read an operator's handlers to inject a signal", () => {
	// Given: a map over a channel built on a runtime that keeps what nun's work returns
	const runtime = keepingRuntime();
	const { receiver } = channel<number>({ panics: runtime.panics });
	const heard: number[] = [];
	receiver
		.map((n) => n * 2)
		.subscribe((signal) => {
			signal.inspect((n) => void heard.push(n));
		});

	// When: it looks through everything nun's work returned to it for handlers
	const handlers = runtime.returned.filter((value) => value !== undefined);

	// Then: nun's work returned nothing to the runtime, so there's nothing to inject through
	assertEquals(handlers, [], "nun's work should return nothing to the runtime");

	assertEquals(heard, [], "nothing should be heard without a send");
});

Deno.test("a runtime that replays an operator's start doesn't start it again", () => {
	// Given: an operator whose start counts its runs, over a runtime that keeps what it is handed
	const runtime = keepingRuntime();
	const { receiver } = channel<number>({ panics: runtime.panics });
	let starts = 0;
	const output = operator({
		source: receiver,
		start: () => {
			starts += 1;
			return { observer: () => {} };
		},
	});
	output.subscribe(() => {});

	// When: the runtime calls every function it was handed again
	replay(runtime.handed);

	// Then: the operator started once
	assertEquals(starts, 1, "an operator's start should run once");
});

Deno.test("a runtime that replays a derived sender's callback sends nothing again", () => {
	// Given: a derived sender whose callback counts its calls, over a keeping runtime
	const runtime = keepingRuntime();
	const { sender, receiver } = channel<number>({ panics: runtime.panics });
	const heard: number[] = [];
	receiver.subscribe((signal) => {
		signal.inspect((n) => void heard.push(n));
	});
	let calls = 0;
	const lengths = sender.preprocess((word: string) => {
		calls += 1;
		return word.length;
	});
	const before = runtime.handed.length;
	lengths.send("ab");

	// When: the runtime calls every function it was handed during the send again
	replay(runtime.handed.slice(before));

	// Then: the callback ran once, and the value was heard once
	assertEquals(calls, 1, "the callback should run once");

	assertEquals(heard, [SENT], "the length should be heard once");
});

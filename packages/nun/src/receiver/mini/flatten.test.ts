/**
 * Flattening a stream of streams: `switchLatest` follows the newest inner
 * receiver, `mergeAll` every one. Both end as `merge` does, pass a failure
 * on at once, and unsubscribe from what they stop hearing without closing it.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, Result } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Ending } from "@/src/ending/mini/core.ts";
import { VirtualScheduler } from "@/src/scheduler/scheduler.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { audience, closeWhenUnobserved } from "./audience.ts";
import { type Channel, channel } from "./channel.ts";
import { close, lifetime, type Receiver, subscribe } from "./core.ts";
import { debounce } from "./debounce.ts";
import { failFast } from "./fail-fast.ts";
import { mergeAll, switchLatest } from "./flatten.ts";
import { map } from "./transform.ts";

/** What a broken inner receiver throws. */
const BROKEN = "broken";

/** The error a failing inner receiver ends with. */
const OFFLINE = "offline";

/** What was thrown: a boundary wraps a foreign throw in a Panic caused by it. */
function thrownBy(payload: unknown): unknown {
	return payload instanceof Panic ? payload.cause : payload;
}

/** An end as text: `done`, `closed by …`, `err …` or `panicked …`. */
function describeEnd(outcome: Outcome<unknown>): string {
	return core.match(outcome)({
		Ok: (end) => {
			if (end instanceof Result) {
				return core.match(end)({
					Ok: () => "ok",
					Err: (error) => `err ${String(error)}`,
				});
			}
			if (end instanceof Ending) {
				return core.match(end)({
					Done: () => "done",
					Closed: ({ by }) => `closed by ${by}`,
				});
			}
			return String(end);
		},
		Panicked: (payload) => `panicked ${String(thrownBy(payload))}`,
	});
}

/** Subscribes to a receiver, recording each signal as text. */
function heardOf<T, R>(receiver: Receiver<T, R>): string[] {
	const heard: string[] = [];
	subscribe(receiver, (signal: Signal<T, R>) => {
		heard.push(
			core.match(signal)({
				Next: (value) => `next ${String(value)}`,
				Ended: describeEnd,
			}),
		);
	});
	return heard;
}

/** A stream of inner receivers, and two inner channels to send through it. */
function streams(): {
	readonly outer: Channel<Receiver<string>>;
	readonly first: Channel<string>;
	readonly second: Channel<string>;
} {
	const panics = definePanicRuntime();
	return {
		outer: channel<Receiver<string>>({ panics }),
		first: channel<string>({ panics }),
		second: channel<string>({ panics }),
	};
}

/** An inner receiver whose first value makes it panic. */
function breaking(inner: Receiver<string>): Receiver<string> {
	return map(inner, (): string => {
		throw BROKEN;
	});
}

Deno.test("switchLatest follows the newest inner receiver, typed as its values", () => {
	// Given: a switch over a stream of receivers
	const { outer, first, second } = streams();
	const switched = switchLatest(outer.receiver);
	const heard = heardOf(switched);

	// When: a second inner arrives, and both inners send
	outer.sender.send(first.receiver);
	first.sender.send("a");
	outer.sender.send(second.receiver);
	first.sender.send("stale");
	second.sender.send("b");

	// Then: only the newest inner's values passed
	assertEquals(
		heard,
		["next a", "next b"],
		"the switch should drop the first inner once the second arrives",
	);
	assertType<IsExact<typeof switched, Receiver<string, Ending>>>(true);
});

Deno.test("switchLatest retires an inner that ends cleanly, and waits for the next", () => {
	// Given: a switch following an inner receiver
	const { outer, first, second } = streams();
	const heard = heardOf(switchLatest(outer.receiver));
	outer.sender.send(first.receiver);

	// When: the inner is done, then another arrives and sends
	first.sender.done();
	outer.sender.send(second.receiver);
	second.sender.send("next");

	// Then: the inner's end didn't end the switch
	assertEquals(
		heard,
		["next next"],
		"an inner's clean end should only retire it",
	);
});

Deno.test("switchLatest ends with the inner's end once the outer has ended too, by intact", () => {
	// Given: a switch following an inner receiver
	const { outer, first } = streams();
	const heard = heardOf(switchLatest(outer.receiver));
	outer.sender.send(first.receiver);

	// When: the outer is done, the inner still sends, then its sender closes
	outer.sender.done();
	first.sender.send("still");
	first.sender.close();

	// Then: the switch ended only with the inner, as Closed by sender
	assertEquals(
		heard,
		["next still", "closed by sender"],
		"the switch should wait for the inner it follows, and end with its end",
	);
});

Deno.test("switchLatest ends with the outer's end when it follows no inner", () => {
	// Given: a switch whose only inner has retired
	const { outer, first } = streams();
	const heard = heardOf(switchLatest(outer.receiver));
	outer.sender.send(first.receiver);
	first.sender.done();

	// When: the outer closes
	outer.sender.close();

	// Then: the switch ended with the outer's own end
	assertEquals(
		heard,
		["closed by sender"],
		"with no inner left, the outer's end should end the switch",
	);
});

Deno.test("switchLatest passes an inner's panic on as a panic, not a close", () => {
	// Given: a switch following an inner that breaks on its first value
	const { outer, first } = streams();
	const heard = heardOf(switchLatest(outer.receiver));
	outer.sender.send(breaking(first.receiver));

	// When: the inner hears a value
	first.sender.send("boom");

	// Then: the switch ended Panicked with the inner's payload
	assertEquals(
		heard,
		[`panicked ${BROKEN}`],
		"an inner's panic should end the switch panicked",
	);
});

Deno.test("switchLatest ends at once on an inner's Err end, typed with it", () => {
	// Given: a switch over fail-fast inners
	const panics = definePanicRuntime();
	const outer = channel<Receiver<string, Result<Ending, string>>>({ panics });
	const inner = channel<Result<string, string>>({ panics });
	const switched = switchLatest(outer.receiver);
	const heard = heardOf(switched);

	// When: the inner sends an Err
	outer.sender.send(failFast(inner.receiver));
	inner.sender.send(Err(OFFLINE));

	// Then: the switch ended with the inner's Err at once
	assertEquals(
		heard,
		[`err ${OFFLINE}`],
		"an inner's Err end should end the switch at once",
	);
	assertType<
		IsExact<typeof switched, Receiver<string, Ending | Result<Ending, string>>>
	>(true);
});

Deno.test("switchLatest ends at once on an inner that already ended with an Err", () => {
	// Given: a fail-fast inner that already failed
	const panics = definePanicRuntime();
	const outer = channel<Receiver<string, Result<Ending, string>>>({ panics });
	const inner = channel<Result<string, string>>({ panics });
	const failed = failFast(inner.receiver);
	inner.sender.send(Err(OFFLINE));
	const heard = heardOf(switchLatest(outer.receiver));

	// When: the switch is handed it
	outer.sender.send(failed);

	// Then: its replayed Err ended the switch
	assertEquals(
		heard,
		[`err ${OFFLINE}`],
		"a replayed Err end should end the switch at once",
	);
});

Deno.test("switchLatest unsubscribes from the inner it drops, and leaves it open", () => {
	// Given: a switch following an inner, which it alone observes
	const { outer, first, second } = streams();
	heardOf(switchLatest(outer.receiver));
	outer.sender.send(first.receiver);
	const before = audience(first.receiver).observers();

	// When: a newer inner replaces it
	outer.sender.send(second.receiver);

	// Then: the dropped inner lost its observer, and is still alive
	assertEquals(before, 1, "the switch should observe the inner it follows");

	assertEquals(
		audience(first.receiver).observers(),
		0,
		"the switch should unsubscribe from the inner it drops",
	);

	assertEquals(
		core.unionKinds(lifetime(first.receiver).phase()),
		"Alive",
		"the switch should not close the inner it drops",
	);
});

Deno.test("an inner viewed through closeWhenUnobserved closes when the switch drops it", () => {
	// Given: a switch following an inner viewed through closeWhenUnobserved
	const { outer, first, second } = streams();
	heardOf(switchLatest(outer.receiver));
	const shared = closeWhenUnobserved(first.receiver);
	outer.sender.send(shared);

	// When: a newer inner replaces it
	outer.sender.send(second.receiver);

	// Then: the view closed, while the inner's own node stayed open
	assertEquals(
		core.unionKinds(lifetime(shared).phase()),
		"Ended",
		"the dropped view should close once the switch was its last observer",
	);

	assertEquals(
		core.unionKinds(first.sender.send("late")),
		"Ok",
		"the inner's own node should stay open: only the view closed",
	);
});

Deno.test("switchLatest drops an inner's waiting value when a newer one arrives", () => {
	// Given: a switch over debounced inners on virtual time
	const scheduler = new VirtualScheduler();
	const { outer, first, second } = streams();
	const heard = heardOf(switchLatest(outer.receiver));
	const delay = 40;
	scheduler.schedule({
		delay: 0,
		work: () => {
			outer.sender.send(debounce(first.receiver, { delay, scheduler }));
			first.sender.send("slow");
		},
	});
	scheduler.schedule({
		delay: 10,
		work: () => {
			outer.sender.send(debounce(second.receiver, { delay, scheduler }));
			second.sender.send("fast");
		},
	});

	// When: the timeline plays past both delays
	scheduler.run();

	// Then: the first inner's value, due after the switch moved on, never passed
	assertEquals(
		heard,
		["next fast"],
		"only the newest inner's value should pass",
	);
});

Deno.test("closing a switch unsubscribes from the outer and the inner, and closes neither", () => {
	// Given: a switch following an inner
	const { outer, first } = streams();
	const switched = switchLatest(outer.receiver);
	const heard = heardOf(switched);
	outer.sender.send(first.receiver);

	// When: the switch is closed
	close(switched);

	// Then: it ended closed by receiver, and let go of both
	assertEquals(
		heard,
		["closed by receiver"],
		"closing the switch should end it closed by receiver",
	);

	assertEquals(
		audience(outer.receiver).observers() + audience(first.receiver).observers(),
		0,
		"the switch should stop observing the outer and the inner",
	);

	assertEquals(
		core.unionKinds(lifetime(first.receiver).phase()),
		"Alive",
		"the inner should stay open",
	);
});

Deno.test("mergeAll interleaves every inner receiver's values in arrival order", () => {
	// Given: a mergeAll over a stream of receivers
	const { outer, first, second } = streams();
	const merged = mergeAll(outer.receiver);
	const heard = heardOf(merged);

	// When: two inners arrive, and both send
	outer.sender.send(first.receiver);
	outer.sender.send(second.receiver);
	first.sender.send("a");
	second.sender.send("b");
	first.sender.send("c");

	// Then: every value passed, in order
	assertEquals(
		heard,
		["next a", "next b", "next c"],
		"mergeAll should hear every inner",
	);
	assertType<IsExact<typeof merged, Receiver<string, Ending>>>(true);
});

Deno.test("mergeAll ends with the last inner's end once the outer has ended, by intact", () => {
	// Given: a mergeAll following two inners
	const { outer, first, second } = streams();
	const heard = heardOf(mergeAll(outer.receiver));
	outer.sender.send(first.receiver);
	outer.sender.send(second.receiver);

	// When: one inner is done, the outer is done, then the other inner closes
	first.sender.done();
	outer.sender.done();
	second.sender.send("still");
	second.sender.close();

	// Then: it ended only with the last inner, as Closed by sender
	assertEquals(
		heard,
		["next still", "closed by sender"],
		"mergeAll should end when its outer and every inner have",
	);
});

Deno.test("mergeAll ends with the outer's end when no inner is live", () => {
	// Given: a mergeAll handed an inner that already ended
	const { outer, first } = streams();
	first.sender.done();
	const heard = heardOf(mergeAll(outer.receiver));
	outer.sender.send(first.receiver);

	// When: the outer closes
	outer.sender.close();

	// Then: the retired inner didn't end it; the outer's end did
	assertEquals(
		heard,
		["closed by sender"],
		"with no inner live, the outer's end should end mergeAll",
	);
});

Deno.test("mergeAll ends at once on an inner's panic, and lets go of the others", () => {
	// Given: a mergeAll following a healthy inner and one that breaks
	const { outer, first, second } = streams();
	const heard = heardOf(mergeAll(outer.receiver));
	outer.sender.send(first.receiver);
	outer.sender.send(breaking(second.receiver));

	// When: the breaking inner hears a value
	second.sender.send("boom");

	// Then: mergeAll ended Panicked, and stopped observing the healthy inner
	assertEquals(
		heard,
		[`panicked ${BROKEN}`],
		"an inner's panic should end mergeAll panicked",
	);

	assertEquals(
		audience(first.receiver).observers(),
		0,
		"mergeAll should unsubscribe from every inner once it ends",
	);
});

Deno.test("mergeAll ends at once on an inner's Err end", () => {
	// Given: a mergeAll over fail-fast inners
	const panics = definePanicRuntime();
	const outer = channel<Receiver<string, Result<Ending, string>>>({ panics });
	const healthy = channel<Result<string, string>>({ panics });
	const failing = channel<Result<string, string>>({ panics });
	const heard = heardOf(mergeAll(outer.receiver));
	outer.sender.send(failFast(healthy.receiver));
	outer.sender.send(failFast(failing.receiver));

	// When: one inner sends an Err
	failing.sender.send(Err(OFFLINE));
	healthy.sender.send(Ok("late"));

	// Then: mergeAll ended with it at once, and heard nothing after
	assertEquals(
		heard,
		[`err ${OFFLINE}`],
		"an inner's Err end should end mergeAll at once",
	);
});

Deno.test("mergeAll ends at once on the outer's panic", () => {
	// Given: a mergeAll over an outer that breaks, following a live inner
	const { outer, first, second } = streams();
	const breakingOuter = map(outer.receiver, (inner): Receiver<string> => {
		if (inner === second.receiver) throw BROKEN;
		return inner;
	});
	const heard = heardOf(mergeAll(breakingOuter));
	outer.sender.send(first.receiver);

	// When: the outer breaks
	outer.sender.send(second.receiver);

	// Then: mergeAll ended Panicked without waiting for the live inner
	assertEquals(
		heard,
		[`panicked ${BROKEN}`],
		"the outer's panic should end mergeAll at once",
	);
});

Deno.test("mergeAll is one observer of each inner, and closing it closes none", () => {
	// Given: a mergeAll following two inners
	const { outer, first, second } = streams();
	const merged = mergeAll(outer.receiver);
	heardOf(merged);
	outer.sender.send(first.receiver);
	outer.sender.send(second.receiver);
	const before = audience(first.receiver).observers();

	// When: it is closed
	close(merged);

	// Then: it had observed each inner once, and now observes none, all left open
	assertEquals(before, 1, "mergeAll should observe each inner once");

	assertEquals(
		audience(first.receiver).observers() +
			audience(second.receiver).observers(),
		0,
		"closing mergeAll should unsubscribe from every inner",
	);

	assertEquals(
		core.unionKinds(lifetime(second.receiver).phase()),
		"Alive",
		"closing mergeAll should leave its inners open",
	);
});

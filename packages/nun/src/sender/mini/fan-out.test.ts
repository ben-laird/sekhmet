/**
 * Mini's `fanOut`: one sender to several, which drops a target that
 * refuses, ends once the last one goes, and counts its targets' audiences
 * together.
 */

import { match } from "@sekhmet/enum/core/mini";
import { Err, isOk, unwrapErr } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { Closed, Done, type Ending } from "@/src/ending/mini/core.ts";
import { isDone } from "@/src/ending/mini/predicates.ts";
import { count, isJoined } from "@/src/presence/mini/mod.ts";
import { audience } from "@/src/receiver/mini/audience.ts";
import { channel } from "@/src/receiver/mini/channel.ts";
import { type Receiver, subscribe } from "@/src/receiver/mini/core.ts";
import { fanOut } from "./fan-out.ts";
import { Sender } from "./sender.ts";

/** Records what a receiver hears: each value, and how it ended. */
function heardOn<T>(receiver: Receiver<T, Ending>): string[] {
	const heard: string[] = [];
	subscribe(receiver, (signal) => {
		heard.push(
			match(signal)({
				Next: (value) => `next ${String(value)}`,
				Ended: (outcome) => {
					return match(outcome)({
						Ok: (end) => (isDone(end) ? "done" : "closed"),
						Panicked: () => "panicked",
					});
				},
			}),
		);
	});
	return heard;
}

/** Two channels of strings, each with a subscriber recording what it hears. */
function twoSinks(): {
	readonly log: { readonly sender: Sender<string>; readonly heard: string[] };
	readonly metrics: {
		readonly sender: Sender<string>;
		readonly receiver: Receiver<string, Ending>;
		readonly heard: string[];
	};
} {
	const panics = definePanicRuntime();
	const log = channel<string>({ panics });
	const metrics = channel<string>({ panics });
	return {
		log: { sender: log.sender, heard: heardOn(log.receiver) },
		metrics: {
			sender: metrics.sender,
			receiver: metrics.receiver,
			heard: heardOn(metrics.receiver),
		},
	};
}

Deno.test("a fan-out sends each value to every target", () => {
	/** The value sent. */
	const VALUE = "a";

	// Given: a fan-out to a log and a metrics sink
	const { log, metrics } = twoSinks();
	const both = fanOut(log.sender, [metrics.sender]);

	// When: it sends
	const sent = both.send(VALUE);

	// Then: both sinks heard it
	assertEquals(isOk(sent), true, "the send should be Ok");

	assertEquals(log.heard, [`next ${VALUE}`], "the log should hear it");

	assertEquals(metrics.heard, [`next ${VALUE}`], "the metrics should hear it");
});

Deno.test("a fan-out drops a target that refuses, and is Ok while one took the value", () => {
	// Given: a fan-out to a log, and a target that refuses and counts its calls
	const panics = definePanicRuntime();
	const log = channel<string>({ panics });
	const heard = heardOn(log.receiver);
	let calls = 0;
	const ended = new Sender<string>({
		deliver: () => {
			calls += 1;
			return Err(Done());
		},
		audience: audience(log.receiver),
		panics,
	});
	const both = fanOut(log.sender, [ended]);

	// When: it sends twice
	const first = both.send("a");
	const second = both.send("b");

	// Then: both are Ok, and the refusing target was asked only once
	assertEquals(isOk(first), true, "the first send should be Ok");

	assertEquals(isOk(second), true, "the second send should be Ok");

	assertEquals(calls, 1, "a dropped target should not be sent to again");

	assertEquals(heard, ["next a", "next b"], "the log should hear both");
});

Deno.test("when the last target goes, the fan-out refuses with that target's ending", () => {
	// Given: a fan-out to two sinks, the metrics one already finished
	const { log, metrics } = twoSinks();
	const both = fanOut(log.sender, [metrics.sender]);
	metrics.sender.done();
	both.send("a");

	// When: the log's own sender closes, and the fan-out sends and finishes
	log.sender.close();
	const last = both.send("b");
	const later = both.send("c");
	const done = both.done();

	// Then: every one is refused with the last target's ending
	assertEquals(
		unwrapErr(last),
		Closed({ by: "sender" }),
		"the send that lost the last target should be refused with its ending",
	);

	assertEquals(
		unwrapErr(later),
		Closed({ by: "sender" }),
		"a later send should be refused the same way",
	);

	assertEquals(
		unwrapErr(done),
		Closed({ by: "sender" }),
		"done should be refused the same way",
	);
});

Deno.test("closing a fan-out ends only the fan-out", () => {
	// Given: a fan-out to two sinks
	const { log, metrics } = twoSinks();
	const both = fanOut(log.sender, [metrics.sender]);

	// When: the fan-out closes, then everyone sends
	both.close();
	const refused = both.send("a");
	log.sender.send("b");
	metrics.sender.send("c");

	// Then: the fan-out refuses, and its targets go on
	assertEquals(
		unwrapErr(refused),
		Closed({ by: "sender" }),
		"a send after the fan-out closed should be Err(Closed({ by: sender }))",
	);

	assertEquals(log.heard, ["next b"], "the log should not hear the close");

	assertEquals(metrics.heard, ["next c"], "the metrics should not hear it");
});

Deno.test("done on a fan-out ends only the fan-out", () => {
	// Given: a fan-out to two sinks
	const { log, metrics } = twoSinks();
	const both = fanOut(log.sender, [metrics.sender]);

	// When: the fan-out finishes, then sends
	const done = both.done();
	const late = both.send("a");

	// Then: only the fan-out ended
	assertEquals(isOk(done), true, "done should be Ok");

	assertEquals(
		unwrapErr(late),
		Done(),
		"a send after done should be Err(Done)",
	);

	assertEquals(isOk(log.sender.send("b")), true, "the log should go on");

	assertEquals(metrics.heard, [], "the metrics should hear nothing");
});

Deno.test("a fan-out's audience sums its targets'", () => {
	// Given: a fan-out to two sinks, and its presence heard
	const { log, metrics } = twoSinks();
	const both = fanOut(log.sender, [metrics.sender]);
	const events: string[] = [];
	subscribe(audience(both).presence(), (signal) => {
		events.push(
			match(signal)({
				Next: (event) => `${isJoined(event) ? "+" : "-"}${count(event)}`,
				Ended: () => "ended",
			}),
		);
	});

	// When: the metrics sink gains a subscriber, then both streams end
	const subscription = subscribe(metrics.receiver, () => {});
	const counted = audience(both).observers();
	subscription.close();
	log.sender.done();
	metrics.sender.done();

	// Then: it heard the sum first, each change with the sum, then its end
	assertEquals(counted, 3, "observers should sum the targets' counts");

	assertEquals(
		events,
		["+2", "+3", "-2", "-1", "-0", "ended"],
		"presence should hear the summed count, then end with every target's",
	);
});

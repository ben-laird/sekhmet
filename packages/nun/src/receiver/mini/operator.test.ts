/** `operator`: a combinator over a sink, which sends when it likes. */

import { match, unionKinds } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import * as outcomes from "@sekhmet/panic/outcome/mini";
import { assert, assertEquals } from "@std/assert";
import { Done, type Ending } from "@/src/ending/mini/core.ts";
import * as ending from "@/src/ending/mini/predicates.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { isEnded } from "@/src/signal/mini/predicates.ts";
import { unwrapEnded } from "@/src/signal/mini/unwrap.ts";
import { channel } from "./channel.ts";
import { close, type Receiver, subscribe } from "./core.ts";
import { operator } from "./operator.ts";

/** Subscribes to a receiver, recording every signal it delivers. */
function signalsOf<T, R>(receiver: Receiver<T, R>): Signal<T, R>[] {
	const heard: Signal<T, R>[] = [];
	subscribe(receiver, (signal) => void heard.push(signal));
	return heard;
}

/** An operator that sends each value twice, and passes the end on. */
function twice<T>(source: Receiver<T>): Receiver<T> {
	return operator({
		source,
		start: (sink) => {
			return {
				observer: (signal) => {
					match(signal)({
						Next: (value) => {
							sink.send(value);
							sink.send(value);
						},
						Ended: sink.end,
					});
				},
			};
		},
	});
	// {}
}

Deno.test("an operator sends through its sink, and passes the end on", () => {
	// Given: an operator sending each value twice
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = signalsOf(twice(receiver));

	// When: a value and the end are sent
	sender.send(1);
	sender.done();

	// Then: the value came through twice, then the end
	assertEquals(
		heard.map(unionKinds),
		["Next", "Next", "Ended"],
		"the operator should send twice, then end",
	);
});

Deno.test("ending through the sink stops the output hearing the source", () => {
	// Given: an operator that ends with Done at its first value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const first = operator<number, Ending, number>({
		source: receiver,
		start: (sink) => {
			return {
				observer: (signal) => {
					match(signal)({
						Next: (value) => {
							sink.send(value);
							sink.end(outcomes.Ok(Done()));
						},
						Ended: sink.end,
					});
				},
			};
		},
	});
	const heard = signalsOf(first);

	// When: two values are sent
	sender.send(1);
	sender.send(2);

	// Then: it heard only the first, then its own end
	assertEquals(
		heard.map(unionKinds),
		["Next", "Ended"],
		"the operator should stop hearing the source once it ended",
	);
});

Deno.test("closing the output releases what start set up, then delivers the source's close", () => {
	// Given: an operator whose start records its release
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const released: string[] = [];
	const output = operator<number, Ending, number>({
		source: receiver,
		start: () => {
			return {
				observer: () => undefined,
				release: () => void released.push("released"),
			};
		},
	});
	const heard = signalsOf(output);

	// When: the output is closed
	close(output);

	// Then: it released, and its subscribers heard Closed by receiver
	assertEquals(released, ["released"], "closing should run the release");

	const [end] = heard;

	assert(
		end !== undefined &&
			isEnded(end) &&
			outcomes.isOkAnd(unwrapEnded(end), (e) => ending.isClosed(e)),
		"the output should close with the closer it was built with",
	);
});

Deno.test("an operator with a new end type carries the source's ends into it", () => {
	// Given: an operator whose end wraps the source's in Ok
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const wrapped = operator({
		source: receiver,
		carry: (end) => Ok(end),
		start: (sink) => {
			return {
				observer: (signal) => {
					match(signal)({
						Next: sink.send,
						Ended: () => undefined,
					});
				},
			};
		},
	});
	const heard = signalsOf(wrapped);

	// When: the output is closed
	close(wrapped);

	// Then: its close is the source's closer, carried into the new end type
	const [end] = heard;

	assert(
		end !== undefined &&
			isEnded(end) &&
			outcomes.isOkAnd(unwrapEnded(end), (result) => {
				return match(result)({
					Ok: (e) => ending.isClosed(e),
					Err: () => false,
				});
			}),
		"the close should be Ok(Closed), the source's closer carried",
	);
});

Deno.test("a throwing handler ends the output with Panicked", () => {
	// Given: a quiet runtime, and an operator whose handler throws
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<number>({ panics });
	const buggy = operator<number, Ending, number>({
		source: receiver,
		start: () => {
			return {
				observer: () => {
					throw "bad handler";
				},
			};
		},
	});
	const heard = signalsOf(buggy);

	// When: a value is sent
	sender.send(1);

	// Then: the output ended with the panic
	const [end] = heard;

	assert(end !== undefined && isEnded(end), "the output should end");

	const outcome = unwrapEnded(end);

	assert(outcomes.isPanicked(outcome), "the end should be Panicked");

	const payload = outcomes.unwrapPanicked(outcome);

	assertEquals(
		payload instanceof Panic ? payload.cause : payload,
		"bad handler",
		"the panic should be caused by the handler's throw",
	);
});

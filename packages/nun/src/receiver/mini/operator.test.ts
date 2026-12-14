/** `operator`: a combinator over a sink, which sends when it likes. */

import { match, unionKinds } from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import {
	definePanicRuntime,
	Panic,
	type PanicRuntime,
} from "@sekhmet/panic/mini";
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
						Ended: sink.forward,
					});
				},
			};
		},
	});
}

/**
 * An operator that holds the values it hears, and sends how many it holds
 * from its `release`: a flush in the wrong place, since the sink is inert
 * by the time `release` runs. It records each step in `log`.
 */
function flushingInRelease({
	source,
	log,
}: {
	readonly source: Receiver<number>;
	readonly log: string[];
}): Receiver<number> {
	return operator({
		source,
		start: (sink) => {
			const pending: number[] = [];
			return {
				observer: (signal) => {
					match(signal)({
						Next: (value) => void pending.push(value),
						Ended: sink.forward,
					});
				},
				release: () => {
					log.push("released");
					sink.send(pending.length);
				},
			};
		},
	});
}

/** Subscribes to a receiver, recording what it hears in `log`. */
function logHeard({
	receiver,
	log,
}: {
	readonly receiver: Receiver<number>;
	readonly log: string[];
}): void {
	subscribe(receiver, (signal) => {
		match(signal)({
			Next: (value) => void log.push(`heard ${value}`),
			Ended: () => void log.push("heard end"),
		});
	});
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
							sink.end(Done());
						},
						Ended: sink.forward,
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

Deno.test("sink.end(r) ends the output with Ok(r), on the operator's own terms", () => {
	/** The error the operator ends with, as a timeout would. */
	const TIMED_OUT = "timed out";

	// Given: an operator whose end is a Result, which gives up at its first value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const givingUp = operator<number, Ending, number, Result<Ending, string>>({
		source: receiver,
		carry: (end) => Ok(end),
		start: (sink) => {
			return {
				observer: (signal) => {
					match(signal)({
						Next: () => sink.end(Err(TIMED_OUT)),
						Ended: (outcome) => {
							sink.forward(outcomes.map(outcome, (end) => Ok(end)));
						},
					});
				},
			};
		},
	});
	const heard = signalsOf(givingUp);

	// When: a value is sent
	sender.send(1);

	// Then: the output ended with Ok(Err(TIMED_OUT)), the bare end wrapped in Ok
	const [end] = heard;

	assert(
		end !== undefined &&
			isEnded(end) &&
			outcomes.isOkAnd(unwrapEnded(end), (result) => {
				return match(result)({
					Ok: () => false,
					Err: (error) => error === TIMED_OUT,
				});
			}),
		"the output should end with Ok(Err(TIMED_OUT))",
	);
});

Deno.test("sink.forward passes a source's Panicked end through unchanged", () => {
	// Given: a quiet runtime that counts its reports, an operator whose
	// handler throws, and a forwarding operator over it
	const { panics, reported } = countingRuntime();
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
	const upstream = signalsOf(buggy);
	const heard = signalsOf(twice(buggy));

	// When: a value is sent, which panics the upstream operator
	sender.send(1);

	// Then: the forwarding operator ended with the same Panicked payload,
	// and the panic was reported only once, upstream
	const [upstreamEnd] = upstream;
	const [end] = heard;

	assert(
		upstreamEnd !== undefined &&
			end !== undefined &&
			isEnded(upstreamEnd) &&
			isEnded(end),
		"both outputs should end",
	);

	const upstreamOutcome = unwrapEnded(upstreamEnd);
	const outcome = unwrapEnded(end);

	assert(
		outcomes.isPanicked(upstreamOutcome) && outcomes.isPanicked(outcome),
		"both ends should be Panicked",
	);

	assertEquals(
		outcomes.unwrapPanicked(outcome),
		outcomes.unwrapPanicked(upstreamOutcome),
		"the forwarded payload should be the source's own",
	);

	assertEquals(reported.length, 1, "the panic should be reported once");
});

Deno.test("closing the output delivers the source's close, then releases what start set up", () => {
	// Given: an operator whose start records its release, with a subscriber
	// recording what it hears in the same log
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const log: string[] = [];
	const output = operator<number, Ending, number>({
		source: receiver,
		start: () => {
			return {
				observer: () => undefined,
				release: () => void log.push("released"),
			};
		},
	});
	const heard = signalsOf(output);
	subscribe(output, (signal) => void log.push(`heard ${unionKinds(signal)}`));

	// When: the output is closed
	close(output);

	// Then: its subscribers heard the close first, then it released
	assertEquals(
		log,
		["heard Ended", "released"],
		"the close should reach subscribers before the release runs",
	);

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

/** A quiet runtime that counts the panics it reports. */
function countingRuntime(): {
	readonly panics: PanicRuntime;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook((report) => void reported.push(report));
	return { panics, reported };
}

/** The cause of a recorded end's panic, if it ended with one. */
function panicCause(heard: readonly Signal<unknown, unknown>[]): unknown {
	const [end] = heard;
	if (end === undefined || !isEnded(end)) return undefined;
	const outcome = unwrapEnded(end);
	if (!outcomes.isPanicked(outcome)) return undefined;
	const payload = outcomes.unwrapPanicked(outcome);
	return payload instanceof Panic ? payload.cause : payload;
}

Deno.test("a throwing start is reported once, and the output has already ended with Panicked", () => {
	// Given: a runtime that counts its reports, and an operator whose start throws
	const { panics, reported } = countingRuntime();
	const { receiver } = channel<number>({ panics });

	// When: the operator is applied, and subscribed to afterwards
	const buggy = operator<number, Ending, number>({
		source: receiver,
		start: () => {
			throw "bad start";
		},
	});
	const heard = signalsOf(buggy);

	// Then: the panic was reported once, and a late subscriber hears it as the end
	assertEquals(reported.length, 1, "the throw should be reported once");

	assertEquals(
		panicCause(heard),
		"bad start",
		"the output should have ended with the start's panic",
	);
});

Deno.test("a throwing carry is reported once, and the output has already ended with Panicked", () => {
	// Given: a runtime that counts its reports, and an operator whose carry throws
	const { panics, reported } = countingRuntime();
	const { receiver } = channel<number>({ panics });

	// When: the operator is applied, and subscribed to afterwards
	const buggy = operator({
		source: receiver,
		carry: (): Ending => {
			throw "bad carry";
		},
		start: (sink) => {
			return { observer: () => sink.send(0) };
		},
	});
	const heard = signalsOf(buggy);

	// Then: the panic was reported once, and a late subscriber hears it as the end
	assertEquals(reported.length, 1, "the throw should be reported once");

	assertEquals(
		panicCause(heard),
		"bad carry",
		"the output should have ended with the carry's panic",
	);
});

Deno.test("an operator's release runs once, on the first of its end and its close", () => {
	// Given: an operator that passes its source's end on, and counts its releases
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	let releases = 0;
	const output = operator<number, Ending, number>({
		source: receiver,
		start: (sink) => {
			return {
				observer: (signal) => {
					match(signal)({ Next: sink.send, Ended: sink.forward });
				},
				release: () => {
					releases += 1;
				},
			};
		},
	});

	// When: the source ends, then the output is closed
	sender.done();
	const onEnd = releases;
	close(output);

	// Then: the end released it, and the close didn't release it again
	assertEquals(onEnd, 1, "the output's end should run the release");

	assertEquals(releases, 1, "the release should run only once");
});

Deno.test("a send from release after close() reaches no subscriber", () => {
	/** The value the source sends, which the operator holds. */
	const HELD = 7;

	// Given: an operator that flushes in its release, holding one value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const log: string[] = [];
	const output = flushingInRelease({ source: receiver, log });
	logHeard({ receiver: output, log });
	sender.send(HELD);

	// When: the output is closed
	close(output);

	// Then: subscribers heard the close, then release ran, and its send was
	// dropped: no value arrives after close()
	assertEquals(
		log,
		["heard end", "released"],
		"release should run after the close, with its sink inert",
	);
});

Deno.test("a send from release after the output's end reaches no subscriber", () => {
	/** The value the source sends, which the operator holds. */
	const HELD = 7;

	// Given: an operator that flushes in its release, holding one value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const log: string[] = [];
	const output = flushingInRelease({ source: receiver, log });
	logHeard({ receiver: output, log });
	sender.send(HELD);

	// When: the source finishes, which ends the output
	sender.done();

	// Then: subscribers heard the end, then release ran, and its send was
	// dropped, as on a close
	assertEquals(
		log,
		["heard end", "released"],
		"release should run after the end, with its sink inert",
	);
});

Deno.test("a send from release after the source closes reaches no subscriber", () => {
	/** The value the source sends, which the operator holds. */
	const HELD = 7;

	// Given: an operator that flushes in its release, holding one value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const log: string[] = [];
	const output = flushingInRelease({ source: receiver, log });
	logHeard({ receiver: output, log });
	sender.send(HELD);

	// When: the source's sender closes, which ends the output
	sender.close();

	// Then: subscribers heard the end, then release ran, its send dropped
	assertEquals(
		log,
		["heard end", "released"],
		"release should run after the end, with its sink inert",
	);
});

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Ending } from "@/src/ending/mini/core.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { type Channel, channel } from "./channel.ts";
import { close, type Receiver, subscribe } from "./core.ts";
import { failFast } from "./fail-fast.ts";
import { merge } from "./merge.ts";
import { map } from "./transform.ts";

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

function heardOf<T>(receiver: Receiver<T>): string[] {
	const heard: string[] = [];
	subscribe(receiver, (signal) => void heard.push(describe(signal)));
	return heard;
}

function arms(): {
	readonly left: Channel<number>;
	readonly right: Channel<string>;
} {
	const panics = definePanicRuntime();
	return {
		left: channel<number>({ panics }),
		right: channel<string>({ panics }),
	};
}

Deno.test("merge interleaves its arms' values in arrival order, typed as their union", () => {
	// Given: a merge of a number arm and a string arm
	const { left, right } = arms();
	const merged = merge(left.receiver, [right.receiver]);
	const heard = heardOf(merged);

	// When: values arrive alternately
	left.sender.send(1);
	right.sender.send("two");
	left.sender.send(3);

	// Then: they came out in arrival order
	assertEquals(
		heard,
		["next 1", "next two", "next 3"],
		"the merge should hear both arms, in order",
	);
	assertType<IsExact<typeof merged, Receiver<number | string>>>(true);
});

Deno.test("an arm's Done or Closed retires it; the last arm's end ends the merge, by intact", () => {
	// Given: a merge of two arms
	const { left, right } = arms();
	const heard = heardOf(merge(left.receiver, [right.receiver]));

	// When: one arm finishes, the other keeps sending, then its sender closes
	left.sender.done();
	right.sender.send("still here");
	right.sender.close();

	// Then: the merge ended only with the last arm, as Closed by sender
	assertEquals(
		heard,
		["next still here", "closed by sender"],
		"the merge should end when its last arm closes",
	);
});

Deno.test("a merge hears self before its other arms, so the last arm's replayed end wins", () => {
	// Given: two arms that already ended, the first closed and the second done
	const { left, right } = arms();
	left.sender.close();
	right.sender.done();

	// When: they are merged and subscribed
	const heard = heardOf(merge(left.receiver, [right.receiver]));

	// Then: the merge heard self's end first and the other arm's last, and
	// ended with the other arm's Done
	assertEquals(
		heard,
		["done"],
		"the merge should end with the last arm's replayed end",
	);
});

Deno.test("a merge over a shared upstream passes each arm's value on as the upstream delivers it", () => {
	// Given: a merge of a receiver with a view mapped from it
	const { left } = arms();
	const tenfold = map(left.receiver, (n) => n * 10);
	const heard = heardOf(merge(left.receiver, [tenfold]));

	// When: one value is sent upstream
	left.sender.send(1);

	// Then: the mapped view heard it first: operators attach when built, so
	// on a shared upstream construction order decides who hears first
	assertEquals(
		heard,
		["next 10", "next 1"],
		"the merge should pass each arm's value on as it arrives",
	);
});

Deno.test("the merge ends with Done when its last arm is done", () => {
	// Given: a merge of two arms
	const { left, right } = arms();
	const heard = heardOf(merge(left.receiver, [right.receiver]));

	// When: one is closed by its receiver, then the other finishes
	close(left.receiver);
	right.sender.done();

	// Then: the merge ended with the last arm's Done
	assertEquals(
		heard,
		["done"],
		"the merge should end with Done when both arms are done",
	);
});

/** Two arms that can fail: fail-fast views of channels of Results. */
function failingArms(): {
	readonly left: Channel<Result<number, string>>;
	readonly right: Channel<Result<string, string>>;
} {
	const panics = definePanicRuntime();
	return {
		left: channel<Result<number, string>>({ panics }),
		right: channel<Result<string, string>>({ panics }),
	};
}

Deno.test("an arm's Err end ends the merge at once and stops it hearing the other arms", () => {
	// Given: a merge of two fail-fast arms, with a direct subscriber on the right arm
	const { left, right } = failingArms();
	const heard: string[] = [];
	subscribe(
		merge(failFast(left.receiver), [failFast(right.receiver)]),
		(signal) => void heard.push(core.unionKinds(signal)),
	);
	const rightDirect: string[] = [];
	subscribe(
		right.receiver,
		(signal) => void rightDirect.push(core.unionKinds(signal)),
	);

	// When: the left arm fails, then the right arm sends
	left.sender.send(Err("offline"));
	const sent = right.sender.send(Ok("after"));

	// Then: the merge ended with the failure; the right arm itself flows on
	assertEquals(heard, ["Ended"], "a failure should end the merge at once");

	assertEquals(rightDirect, ["Next"], "the other arm should flow on");

	assertEquals(
		core.unionKinds(sent),
		"Ok",
		"the other arm should still accept sends",
	);
});

Deno.test("an arm that already failed fails the merge as it is built", () => {
	// Given: a fail-fast arm that failed before the merge
	const { left, right } = failingArms();
	const failed = failFast(left.receiver);
	left.sender.send(Err("early"));

	// When: the merge is built and subscribed
	const heard: string[] = [];
	subscribe(
		merge(failed, [failFast(right.receiver)]),
		(signal) => void heard.push(core.unionKinds(signal)),
	);
	right.sender.send(Ok("ignored"));

	// Then: the merge's subscriber heard only the failure
	assertEquals(
		heard,
		["Ended"],
		"an early failure should end the merge at once",
	);
});

/** Subscribes to a merge of fail-fast arms, recording `next …`, `ok` or `err …`. */
function heardOfFailing(
	merged: Receiver<string | number, Result<Ending, string>>,
): string[] {
	const heard: string[] = [];
	subscribe(merged, (signal) => {
		core.match(signal)({
			Next: (value) => void heard.push(`next ${String(value)}`),
			Ended: (outcome) => {
				const end = core.match(outcome)({
					Ok: (result) => {
						return core.match(result)({
							Ok: () => "ok",
							Err: (error) => `err ${error}`,
						});
					},
					Panicked: () => "panicked",
				});
				heard.push(end);
			},
		});
	});
	return heard;
}

Deno.test("with onErr drain, an Err arm ending first retires, and the merge ends with its Err", () => {
	// Given: a draining merge of two fail-fast arms
	const { left, right } = failingArms();
	const heard = heardOfFailing(
		merge(failFast(left.receiver), {
			inputs: [failFast(right.receiver)],
			onErr: "drain",
		}),
	);

	// When: the left arm fails, the right arm sends, then finishes
	left.sender.send(Err("offline"));
	right.sender.send(Ok("after"));
	right.sender.done();

	// Then: the right arm's value came through, and the merge ended with the
	// left arm's Err, not the right arm's clean end
	assertEquals(
		heard,
		["next after", "err offline"],
		"a drained merge should end with the Err it retired first",
	);
});

Deno.test("with onErr drain, an Err arm ending last ends the merge with its Err", () => {
	// Given: a draining merge of two fail-fast arms
	const { left, right } = failingArms();
	const heard = heardOfFailing(
		merge(failFast(left.receiver), {
			inputs: [failFast(right.receiver)],
			onErr: "drain",
		}),
	);

	// When: the right arm finishes, then the left arm fails
	right.sender.done();
	left.sender.send(Err("offline"));

	// Then: the merge ended with the Err, whatever order the arms ended in
	assertEquals(
		heard,
		["err offline"],
		"a drained merge should end with the Err even when it comes last",
	);
});

Deno.test("with onErr drain, an arm's panic still ends the merge at once", () => {
	// Given: a quiet runtime, and a draining merge whose left arm throws on 2
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const left = channel<number>({ panics });
	const right = channel<string>({ panics });
	const buggy = map(left.receiver, (n) => {
		if (n === 2) throw "bad mapping";
		return n;
	});
	const heard = heardOf(
		merge(buggy, { inputs: [right.receiver], onErr: "drain" }),
	);

	// When: the bug fires, then the right arm sends
	left.sender.send(2);
	right.sender.send("after");

	// Then: the merge ended with the panic and heard nothing more
	assertEquals(
		heard,
		["panicked bad mapping"],
		"a panic should end even a draining merge",
	);
});

Deno.test("merge infers its inputs as a tuple, in either form", () => {
	// Given: arms of three value types
	const panics = definePanicRuntime();
	const numbers = channel<number>({ panics });
	const words = channel<string>({ panics });
	const flags = channel<boolean>({ panics });

	// When: they are merged with the array and the object form
	const listed = merge(numbers.receiver, [words.receiver, flags.receiver]);
	const optioned = merge(numbers.receiver, {
		inputs: [words.receiver, flags.receiver],
	});

	// Then: both are receivers of the union of every arm's values
	assertType<
		IsExact<typeof listed, Receiver<number | string | boolean, Ending>>
	>(true);
	assertType<
		IsExact<typeof optioned, Receiver<number | string | boolean, Ending>>
	>(true);
});

Deno.test("closing the merge severs its subscribers and leaves its arms alone", () => {
	// Given: a merge, and a direct subscriber on one arm
	const { left, right } = arms();
	const merged = merge(left.receiver, [right.receiver]);
	const heard = heardOf(merged);
	const leftDirect = heardOf(left.receiver);

	// When: the merge is closed, then the arm sends
	close(merged);
	left.sender.send(1);

	// Then: the merge's subscriber heard Closed by receiver; the arm flows on
	assertEquals(
		heard,
		["closed by receiver"],
		"closing the merge should close it by receiver",
	);

	assertEquals(
		leftDirect,
		["next 1"],
		"the arm should flow on after the merge closes",
	);
});

Deno.test("an arm's Panicked ends the merge at once", () => {
	// Given: a merge whose left arm is a mapping that throws on 2
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const left = channel<number>({ panics });
	const right = channel<string>({ panics });
	const buggy = map(left.receiver, (n) => {
		if (n === 2) throw "bad mapping";
		return n;
	});
	const heard = heardOf(merge(buggy, [right.receiver]));

	// When: the bug fires, then the right arm sends
	left.sender.send(1);
	left.sender.send(2);
	right.sender.send("after");

	// Then: the merge ended with the panic, and heard nothing more
	assertEquals(
		heard,
		["next 1", "panicked bad mapping"],
		"the merge should end with the panic and hear nothing more",
	);
});

/** What a feedback arm sends while the merge still hears it. */
const FEEDBACK = "feedback";

Deno.test("a secondary arm is heard until the primaries end, then let go", () => {
	// Given: a merge of a primary arm and a secondary one, and a direct
	// subscriber on the secondary
	const { left, right } = arms();
	const heard = heardOf(
		merge(left.receiver, [{ input: right.receiver, mode: "secondary" }]),
	);
	const rightDirect = heardOf(right.receiver);

	// When: both send, the primary finishes, then the secondary sends again
	left.sender.send(1);
	right.sender.send(FEEDBACK);
	left.sender.done();
	right.sender.send("late");

	// Then: the merge ended with the primary's end, and heard nothing after;
	// the secondary was let go, not closed, so it flows on
	assertEquals(
		heard,
		["next 1", `next ${FEEDBACK}`, "done"],
		"the merge should end when its primary does",
	);

	assertEquals(
		rightDirect,
		[`next ${FEEDBACK}`, "next late"],
		"the secondary arm should flow on after the merge lets it go",
	);
});

Deno.test("a secondary arm's clean or Err end retires only that arm", () => {
	// Given: a merge of a primary arm, a secondary arm that will finish,
	// and a fail-fast secondary arm that will fail
	const panics = definePanicRuntime();
	const primary = channel<number>({ panics });
	const finishing = channel<string>({ panics });
	const failing = channel<Result<string, string>>({ panics });
	const heard = heardOf(
		merge(primary.receiver, [
			{ input: finishing.receiver, mode: "secondary" },
			{ input: failFast(failing.receiver), mode: "secondary" },
		]),
	);

	// When: one secondary finishes, the other fails, then the primary sends
	finishing.sender.done();
	failing.sender.send(Err("offline"));
	primary.sender.send(1);

	// Then: the merge went on hearing its primary, under the default
	// onErr "stop" too
	assertEquals(
		heard,
		["next 1"],
		"a secondary arm's ends should not end the merge",
	);
});

/** The value a buggy mapping throws on. */
const BAD_INPUT = 2;

Deno.test("a secondary arm's panic ends the merge at once", () => {
	// Given: a quiet runtime, and a merge whose secondary arm throws on one value
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const primary = channel<string>({ panics });
	const feedback = channel<number>({ panics });
	const buggy = map(feedback.receiver, (n) => {
		if (n === BAD_INPUT) throw "bad mapping";
		return n;
	});
	const heard = heardOf(
		merge(primary.receiver, [{ input: buggy, mode: "secondary" }]),
	);

	// When: the bug fires, then the primary sends
	feedback.sender.send(BAD_INPUT);
	primary.sender.send("after");

	// Then: the merge ended with the panic, a bug, and heard nothing more
	assertEquals(
		heard,
		["panicked bad mapping"],
		"a secondary arm's panic should end the merge",
	);
});

/** What the marked primary arm sends after self has finished. */
const STILL_HERE = "still here";

Deno.test("an arm marked primary is a bare receiver: the merge waits for it", () => {
	// Given: a merge whose other arm is marked primary
	const { left, right } = arms();
	const heard = heardOf(
		merge(left.receiver, [{ input: right.receiver, mode: "primary" }]),
	);

	// When: self finishes, then the marked arm sends and closes
	left.sender.done();
	right.sender.send(STILL_HERE);
	right.sender.close();

	// Then: the merge ended only with the marked arm
	assertEquals(
		heard,
		[`next ${STILL_HERE}`, "closed by sender"],
		"a primary arm should keep the merge going",
	);
});

Deno.test("a merge's end type comes from its primary arms only", () => {
	// Given: a primary arm that ends with an Ending, and a fail-fast
	// secondary arm that ends with a Result
	const panics = definePanicRuntime();
	const spans = channel<string>({ panics });
	const selfMetrics = channel<Result<number, string>>({ panics });

	// When: they are merged in either form
	const listed = merge(spans.receiver, [
		{ input: failFast(selfMetrics.receiver), mode: "secondary" },
	]);
	const optioned = merge(spans.receiver, {
		inputs: [{ input: failFast(selfMetrics.receiver), mode: "secondary" }],
		onErr: "drain",
	});

	// Then: the values are every arm's, and the end is the primary's
	assertType<IsExact<typeof listed, Receiver<string | number, Ending>>>(true);

	assertType<IsExact<typeof optioned, Receiver<string | number, Ending>>>(true);
});

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Ending } from "@/src/ending/mini/core.ts";
import * as ending from "@/src/ending/mini/match.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { match } from "@/src/signal/mini/match.ts";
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
			return ending.match(end)({
				Done: () => "done",
				Closed: ({ by }) => `closed by ${by}`,
			});
		},
		Panicked: (payload) => `panicked ${String(thrownBy(payload))}`,
	});
}

/** A signal as text: `next …`, or its end. */
function describe(signal: Signal<unknown>): string {
	return match(signal)({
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

Deno.test("with onErr retire, an arm's Err end retires only that arm", () => {
	// Given: a merge of two fail-fast arms that keeps going past an Err
	const { left, right } = failingArms();
	const heard: string[] = [];
	const merged = merge(failFast(left.receiver), {
		inputs: [failFast(right.receiver)],
		onErr: "retire",
	});
	subscribe(merged, (signal) => void heard.push(core.unionKinds(signal)));

	// When: the left arm fails, the right arm sends, then finishes
	left.sender.send(Err("offline"));
	right.sender.send(Ok("after"));
	right.sender.done();

	// Then: the failure retired the left arm only; the merge heard the right
	// arm's value, and ended with its end
	assertEquals(
		heard,
		["Next", "Ended"],
		"an Err should retire only its own arm",
	);
});

Deno.test("with onErr retire, an arm's panic still ends the merge at once", () => {
	// Given: a quiet runtime, and a retiring merge whose left arm throws on 2
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const left = channel<number>({ panics });
	const right = channel<string>({ panics });
	const buggy = map(left.receiver, (n) => {
		if (n === 2) throw "bad mapping";
		return n;
	});
	const heard = heardOf(
		merge(buggy, { inputs: [right.receiver], onErr: "retire" }),
	);

	// When: the bug fires, then the right arm sends
	left.sender.send(2);
	right.sender.send("after");

	// Then: the merge ended with the panic and heard nothing more
	assertEquals(
		heard,
		["panicked bad mapping"],
		"a panic should end even a retiring merge",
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

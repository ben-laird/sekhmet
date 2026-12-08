import { match } from "@sekhmet/enum/core/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Signal } from "@/src/signal/mini/core.ts";
import { type Channel, channel } from "./channel.ts";
import { close, type Receiver, subscribe } from "./core.ts";
import { merge } from "./merge.ts";
import { map } from "./transform.ts";

/** What was thrown: a boundary wraps a foreign throw in a Panic caused by it. */
function thrownBy(payload: unknown): unknown {
	return payload instanceof Panic ? payload.cause : payload;
}

function describe(signal: Signal<unknown, unknown>): string {
	return match(signal)({
		Next: (value) => `next ${String(value)}`,
		Done: () => "done",
		Failed: (error) => `failed ${String(error)}`,
		Closed: ({ by }) => `closed by ${by}`,
		Panicked: (payload) => `panicked ${String(thrownBy(payload))}`,
	});
}

function heardOf<T>(receiver: Receiver<T, unknown>): string[] {
	const heard: string[] = [];
	subscribe(receiver, (signal) => void heard.push(describe(signal)));
	return heard;
}

function arms(): {
	readonly left: Channel<number, string>;
	readonly right: Channel<string, string>;
} {
	const panics = definePanicRuntime();
	return {
		left: channel<number, string>({ panics }),
		right: channel<string, string>({ panics }),
	};
}

Deno.test("merge interleaves its arms' values in arrival order, typed as their union", () => {
	// Given: a merge of a number arm and a string arm
	const { left, right } = arms();
	const merged = merge(left.receiver, right.receiver);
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
	assertType<IsExact<typeof merged, Receiver<number | string, string>>>(true);
});

Deno.test("an arm's Done or Closed retires it; the last arm's terminal ends the merge, by intact", () => {
	// Given: a merge of two arms
	const { left, right } = arms();
	const heard = heardOf(merge(left.receiver, right.receiver));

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
	const heard = heardOf(merge(left.receiver, right.receiver));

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

Deno.test("an arm's Failed ends the merge at once and stops it hearing the other arms", () => {
	// Given: a merge of two arms, with a direct subscriber on the right arm
	const { left, right } = arms();
	const heard = heardOf(merge(left.receiver, right.receiver));
	const rightDirect = heardOf(right.receiver);

	// When: the left arm fails, then the right arm sends
	left.sender.fail("offline");
	const sent = right.sender.send("after");

	// Then: the merge ended with the failure; the right arm itself flows on
	assertEquals(
		heard,
		["failed offline"],
		"a failure should end the merge at once",
	);

	assertEquals(rightDirect, ["next after"], "the other arm should flow on");

	assertEquals(
		match(sent)({ Ok: () => "ok", Err: () => "err" }),
		"ok",
		"the other arm should still accept sends",
	);
});

Deno.test("an arm that already failed fails the merge as it is built", () => {
	// Given: an arm that failed before the merge
	const { left, right } = arms();
	left.sender.fail("early");

	// When: the merge is built and subscribed
	const heard = heardOf(merge(left.receiver, right.receiver));
	right.sender.send("ignored");

	// Then: the merge's subscriber heard only the failure
	assertEquals(
		heard,
		["failed early"],
		"an early failure should end the merge at once",
	);
});

Deno.test("closing the merge severs its subscribers and leaves its arms alone", () => {
	// Given: a merge, and a direct subscriber on one arm
	const { left, right } = arms();
	const merged = merge(left.receiver, right.receiver);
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

Deno.test("an arm's Panicked ends the merge at once, like a failure", () => {
	// Given: a merge whose left arm is a mapping that throws on 2
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const left = channel<number, string>({ panics });
	const right = channel<string, string>({ panics });
	const buggy = map(left.receiver, (n) => {
		if (n === 2) throw "bad mapping";
		return n;
	});
	const heard = heardOf(merge(buggy, right.receiver));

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

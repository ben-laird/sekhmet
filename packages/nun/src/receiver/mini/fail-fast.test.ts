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
import { channel } from "./channel.ts";
import { close, type Receiver, subscribe } from "./core.ts";
import { failFast } from "./fail-fast.ts";
import { map } from "./transform.ts";

/** What was thrown: a boundary wraps a foreign throw in a Panic caused by it. */
function thrownBy(payload: unknown): unknown {
	return payload instanceof Panic ? payload.cause : payload;
}

/** An Ending as text: `done` or `closed by …`. */
function describeEnding(end: Ending): string {
	return ending.match(end)({
		Done: () => "done",
		Closed: ({ by }) => `closed by ${by}`,
	});
}

/** A fail-fast end as text: `failed …`, an Ending, or `panicked …`. */
function describeEnd(outcome: Outcome<Result<Ending, unknown>>): string {
	return core.match(outcome)({
		Ok: (end) => {
			return core.match(end)({
				Ok: describeEnding,
				Err: (error) => `failed ${String(error)}`,
			});
		},
		Panicked: (payload) => `panicked ${String(thrownBy(payload))}`,
	});
}

/** A signal as text: `next …`, or its end. */
function describe(signal: Signal<unknown, Result<Ending, unknown>>): string {
	return match(signal)({
		Next: (value) => `next ${String(value)}`,
		Ended: describeEnd,
	});
}

function heardOf<T>(receiver: Receiver<T, Result<Ending, unknown>>): string[] {
	const heard: string[] = [];
	subscribe(receiver, (signal) => void heard.push(describe(signal)));
	return heard;
}

Deno.test("failFast passes each Ok's value, and the first Err ends the stream", () => {
	// Given: a fail-fast view of a channel of Results, and a direct subscriber
	const { sender, receiver } = channel<Result<number, string>>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf(failFast(receiver));
	const direct: string[] = [];
	subscribe(receiver, (signal) => void direct.push(String(signal)));

	// When: an Ok, an Err, then another Ok are sent
	sender.send(Ok(1));
	sender.send(Err("offline"));
	sender.send(Ok(2));

	// Then: the view heard the value, then the failure, and nothing after it;
	// the source itself flowed on
	assertEquals(
		heard,
		["next 1", "failed offline"],
		"the first Err should end the fail-fast view",
	);

	assertEquals(
		direct.length,
		3,
		"the source's own subscribers should hear every Result",
	);
});

Deno.test("failFast passes the source's end as Ok", () => {
	// Given: a fail-fast view
	const { sender, receiver } = channel<Result<number, string>>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf(failFast(receiver));

	// When: the source finishes
	sender.done();

	// Then: its Done came through inside Ok
	assertEquals(heard, ["done"], "the source's end should pass as Ok");
});

Deno.test("closing a fail-fast view closes it by receiver, as Ok", () => {
	// Given: a fail-fast view
	const { receiver } = channel<Result<number, string>>({
		panics: definePanicRuntime(),
	});
	const view = failFast(receiver);
	const heard = heardOf(view);

	// When: the view is closed
	close(view);

	// Then: its subscribers heard Closed by receiver inside Ok
	assertEquals(
		heard,
		["closed by receiver"],
		"closing the view should end it with Ok(Closed by receiver)",
	);
});

Deno.test("failFast passes a panic through as it is", () => {
	// Given: a quiet runtime, and a fail-fast view over a mapping that throws on 2
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<number>({ panics });
	const results = map(receiver, (n): Result<number, string> => {
		if (n === 2) throw "bad mapping";
		return Ok(n);
	});
	const heard = heardOf(failFast(results));

	// When: the bug fires
	sender.send(1);
	sender.send(2);

	// Then: the view ended with the panic, not a failure
	assertEquals(
		heard,
		["next 1", "panicked bad mapping"],
		"a panic should pass through failFast as Panicked",
	);
});

Deno.test("a late subscriber to a failed view hears the failure at once", () => {
	// Given: a fail-fast view that already failed
	const { sender, receiver } = channel<Result<number, string>>({
		panics: definePanicRuntime(),
	});
	const view = failFast(receiver);
	sender.send(Err("early"));

	// When: someone subscribes afterwards
	const late = heardOf(view);

	// Then: they heard the failure at once
	assertEquals(
		late,
		["failed early"],
		"a late subscriber should hear the failure",
	);
});

Deno.test("failFast's end is a Result of the source's end and the error", () => {
	// Given: a channel of Results
	const { receiver } = channel<Result<number, "offline">>({
		panics: definePanicRuntime(),
	});

	// When: it is lifted
	const view = failFast(receiver);

	// Then: its values are the Ok type and its end a Result
	assertType<IsExact<typeof view, Receiver<number, Result<Ending, "offline">>>>(
		true,
	);
});

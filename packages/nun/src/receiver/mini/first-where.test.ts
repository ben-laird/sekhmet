/**
 * `firstWhere`: a `Vow` of the first value that satisfies a predicate,
 * `Ok(Err(end))` when the stream ends first, and `Panicked` on a panic
 * upstream or in the predicate. It lets go of its source once settled.
 */

import * as core from "@sekhmet/enum/core/mini";
import { expectReady } from "@sekhmet/enum/poll/mini";
import { Err, type Result } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import type { Outcome } from "@sekhmet/panic/outcome/mini";
import { isPending, poll, type Vow } from "@sekhmet/vow/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Ending } from "@/src/ending/mini/core.ts";
import { audience } from "./audience.ts";
import { channel } from "./channel.ts";
import { close } from "./core.ts";
import { failFast } from "./fail-fast.ts";
import { firstWhere } from "./first-where.ts";
import { map } from "./transform.ts";

/** What was thrown: a boundary wraps a foreign throw in a Panic caused by it. */
function thrownBy(payload: unknown): unknown {
	return payload instanceof Panic ? payload.cause : payload;
}

/** An `Ending` as text: `done` or `closed by …`. */
function describeEnding(end: Ending): string {
	return core.match(end)({
		Done: () => "done",
		Closed: ({ by }) => `closed by ${by}`,
	});
}

/** How a settled `firstWhere` came out, as text: `found …`, `ended …` or `panicked …`. */
function settled<T>(vow: Vow<Outcome<Result<T, Ending>>>): string {
	const outcome = expectReady(poll(vow), "firstWhere should have settled");
	return core.match(outcome)({
		Ok: (result) => {
			return core.match(result)({
				Ok: (value) => `found ${String(value)}`,
				Err: (end) => `ended ${describeEnding(end)}`,
			});
		},
		Panicked: (payload) => `panicked ${String(thrownBy(payload))}`,
	});
}

Deno.test("firstWhere settles with the first value that satisfies the predicate", () => {
	// Given: a wait for the first even number
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const firstEven = firstWhere(receiver, (n) => n % 2 === 0);

	// When: odd values flow, then two even ones
	sender.send(1);
	const pendingAfterOdd = isPending(firstEven);
	for (const n of [3, 4, 6]) {
		sender.send(n);
	}

	// Then: it waited through the odd values and settled with the first even one
	assertEquals(pendingAfterOdd, true, "an odd value should not settle it");

	assertEquals(settled(firstEven), "found 4", "it should hold the first match");
});

Deno.test("firstWhere settles with the end when the stream ends first", () => {
	// Given: a wait for a value that never comes
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const negative = firstWhere(receiver, (n) => n < 0);

	// When: the stream ends after values that don't match
	sender.send(1);
	sender.done();

	// Then: it settled with the end, in Ok(Err(end))
	assertEquals(
		settled(negative),
		"ended done",
		"an end before a match should settle Ok(Err(end))",
	);
});

Deno.test("firstWhere on a stream that already ended settles at once", () => {
	// Given: a channel whose sender closed
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	sender.close();

	// When: firstWhere is called
	const any = firstWhere(receiver, () => true);

	// Then: it settled during the call, with the stream's end
	assertEquals(
		settled(any),
		"ended closed by sender",
		"an ended stream should settle with its end at once",
	);
});

Deno.test("closing the receiver gives up the wait", () => {
	// Given: a wait on a receiver
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const any = firstWhere(receiver, () => true);

	// When: the receiver closes
	close(receiver);

	// Then: it settled with the receiver's close
	assertEquals(
		settled(any),
		"ended closed by receiver",
		"closing the receiver should settle the wait with its close",
	);
});

Deno.test("a panic upstream settles firstWhere with Panicked", () => {
	/** The value the mapping throws on. */
	const POISON = 2;

	// Given: a quiet runtime, and a wait on a mapping that throws on POISON
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<number>({ panics });
	const mapped = map(receiver, (n) => {
		if (n === POISON) throw new Error("bad value");
		return n;
	});
	const big = firstWhere(mapped, (n) => n > 10);

	// When: the bug fires
	sender.send(1);
	sender.send(POISON);

	// Then: the panic came out as Panicked, not as an end
	assertEquals(
		settled(big),
		"panicked Error: bad value",
		"a panic upstream should settle Panicked",
	);
});

Deno.test("a predicate that throws is reported once and settles firstWhere with Panicked", () => {
	// Given: a runtime that records reports, and a predicate that throws
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));
	const { sender, receiver } = channel<number>({ panics });
	const found = firstWhere(receiver, () => {
		throw new Error("bad predicate");
	});

	// When: a value reaches the predicate
	sender.send(1);

	// Then: the panic was reported once, and settled the wait
	assertEquals(
		settled(found),
		"panicked Error: bad predicate",
		"a throwing predicate should settle Panicked",
	);

	assertEquals(reported.length, 1, "the panic should be reported once");
});

Deno.test("firstWhere stops observing its source once settled", () => {
	// Given: a wait on a receiver, counted among its observers
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	firstWhere(receiver, (n) => n > 1);
	const whileWaiting = audience(receiver).observers();

	// When: a match arrives
	sender.send(2);

	// Then: it observed the source while waiting, and let go once settled
	assertEquals(
		whileWaiting,
		1,
		"a waiting firstWhere should observe its source",
	);

	assertEquals(
		audience(receiver).observers(),
		0,
		"a settled firstWhere should stop observing its source",
	);
});

Deno.test("firstWhere narrows to the type a type-guard predicate guards", () => {
	// Given: a channel of numbers and strings
	const { sender, receiver } = channel<number | string>({
		panics: definePanicRuntime(),
	});

	// When: firstWhere waits with a type guard
	const firstNumber = firstWhere(
		receiver,
		(value): value is number => typeof value === "number",
	);
	sender.send("a");
	sender.send(7);

	// Then: the found value is typed as the guarded type
	assertType<IsExact<typeof firstNumber, Vow<Outcome<Result<number, Ending>>>>>(
		true,
	);

	assertEquals(settled(firstNumber), "found 7", "it should find the number");
});

Deno.test("an Err end from failFast settles with the end, not as a panic", () => {
	// Given: a wait on a fail-fast view
	const { sender, receiver } = channel<Result<number, string>>({
		panics: definePanicRuntime(),
	});
	const big = firstWhere(failFast(receiver), (n) => n > 10);

	// When: the source fails
	sender.send(Err("offline"));

	// Then: the wait settled Ok(Err(end)), the end being failFast's Err
	const outcome = expectReady(poll(big), "firstWhere should have settled");
	const how = core.match(outcome)({
		Ok: (result) => {
			return core.match(result)({
				Ok: () => "found",
				Err: (end) => {
					return core.match(end)({
						Ok: () => "ended cleanly",
						Err: (error) => `failed ${error}`,
					});
				},
			});
		},
		Panicked: () => "panicked",
	});

	assertEquals(how, "failed offline", "an Err end is an end, not a panic");
});

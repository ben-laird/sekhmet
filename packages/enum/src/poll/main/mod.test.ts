import { Panic } from "@sekhmet/primordials/panic";
import {
	assertEquals,
	assertInstanceOf,
	assertThrows,
	unreachable,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as coreMini from "@/src/core/mini/mod.ts";
import { Option } from "@/src/option/main/mod.ts";
import { Err, Ok, Result } from "@/src/result/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { Pending, Poll, Ready } from "./mod.ts";

Deno.test("Poll methods chain on main constructors", () => {
	// Given: a main Ready and a main Pending
	const ready = Ready(5);
	const pending = Pending<number>();

	// When: mapping twice
	const mappedReady = ready.map((n) => n * 2).map((n) => `${n}`);
	const mappedPending = pending.map((n) => n * 2).map((n) => `${n}`);

	// Then: the results are main Polls in the expected states
	assertInstanceOf(mappedReady, Poll, "a mapped Ready should be a main Poll");

	assertEquals(
		mappedReady.isReady(),
		true,
		"a Ready should stay Ready through maps",
	);

	assertEquals(
		coreMini.union(mappedReady),
		"10",
		"a Ready's value should run through each map in order",
	);

	assertEquals(
		mappedPending.isPending(),
		true,
		"a Pending should stay Pending through maps",
	);
});

Deno.test("Poll.expectReady unwraps a chained Ready and throws on Pending", () => {
	// Given: a main Ready and a main Pending
	/** expectReady's panic message for a Pending. */
	const MESSAGE = "not yet";

	const ready = Ready(5);
	const pending = Pending<number>();

	// When: mapping, then expecting each to be ready
	const value = ready.map((n) => n * 2).expectReady("should be ready");

	// Then: the Ready value comes out, and Pending throws the message
	assertEquals(value, 10, "expectReady should give a mapped Ready's value");

	assertThrows(
		() => pending.expectReady(MESSAGE),
		Panic,
		MESSAGE,
		"expectReady should panic on a Pending with its message",
	);
});

Deno.test("main Poll is an instance of mini Poll and mini Enum", () => {
	// Given: a main Ready
	const poll = Ready(1);

	// When: checking it against the mini classes
	const classes = [
		poll instanceof Poll,
		poll instanceof mini.Poll,
		poll instanceof coreMini.Enum,
	];

	// Then: it is all of them, so mini functions accept it
	assertEquals(
		classes,
		[true, true, true],
		"a main Poll should be a main Poll, a mini Poll and a mini Enum",
	);

	assertEquals(
		mini.isReady(poll),
		true,
		"a mini predicate should accept a main Ready",
	);
});

Deno.test("main isReady() narrows to Ready and keeps a main Poll<T>", async (t) => {
	await t.step(
		"the guarded poll matches on Ready alone and keeps its methods",
		() => {
			// Given: a main Poll typed as either variant
			/** The Ready's payload, read through the narrowed match. */
			const PAYLOAD = 42;

			const poll: Poll<number> = Ready(PAYLOAD);

			// When: guarding it with isReady()
			if (poll.isReady()) {
				// Then: only the Ready arm is required, the payload is a number,
				// and main methods still chain
				const value = coreMini.match(poll)({ Ready: (n) => n });
				assertType<IsExact<typeof value, number>>(true);

				assertEquals(
					value,
					PAYLOAD,
					"the narrowed Ready should match with a Ready arm alone",
				);

				assertEquals(
					poll.map((n) => n + 1).isReady(),
					true,
					"the narrowed Ready should keep its main methods",
				);
			} else {
				unreachable("a Ready should pass isReady");
			}
		},
	);

	await t.step("an unguarded poll needs the Pending arm too", () => {
		// Given: a main Poll typed as either variant
		/** The Ready's payload, returned by the Ready arm. */
		const PAYLOAD = 42;

		const poll: Poll<number> = Ready(PAYLOAD);

		// When: matching it with only a Ready arm
		// @ts-expect-error: the Pending arm is missing
		const value = coreMini.match(poll)({ Ready: (n: number) => n });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			PAYLOAD,
			"the rejected match should still run the Ready arm at runtime",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Poll typed as either variant
		const poll: Poll<number> = Pending();

		// When: the guard fails
		if (poll.isReady()) {
			unreachable("a Pending should not pass isReady");
		} else {
			// Then: the poll keeps its declared type
			assertType<IsExact<typeof poll, Poll<number>>>(true);
		}
	});
});

Deno.test("main isPending() narrows to Pending and to a main Poll<never>", async (t) => {
	await t.step(
		"the guarded poll matches on Pending alone and fits any Poll",
		() => {
			// Given: a main Poll typed as either variant
			/** What the Pending arm returns. */
			const LABEL = "waiting";

			const poll: Poll<number> = Pending();

			// When: guarding it with isPending()
			if (poll.isPending()) {
				// Then: only the Pending arm is required, and it is a main Poll of any type
				assertEquals(
					coreMini.match(poll)({ Pending: () => LABEL }),
					LABEL,
					"the narrowed Pending should match with a Pending arm alone",
				);
				const other: Poll<string> = poll;

				assertEquals(
					other.map((s) => s.length).isPending(),
					true,
					"the narrowed Pending should fit a Poll of any type and keep its methods",
				);
			} else {
				unreachable("a Pending should pass isPending");
			}
		},
	);

	await t.step("an unguarded poll needs the Ready arm too", () => {
		// Given: a main Poll typed as either variant
		/** What the Pending arm returns. */
		const LABEL = "waiting";

		const poll: Poll<number> = Pending();

		// When: matching it with only a Pending arm
		// @ts-expect-error: the Ready arm is missing
		const label = coreMini.match(poll)({ Pending: () => LABEL });

		// Then: the match is rejected at compile time
		assertEquals(
			label,
			LABEL,
			"the rejected match should still run the Pending arm at runtime",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Poll typed as either variant
		const poll: Poll<number> = Ready(42);

		// When: the guard fails
		if (poll.isPending()) {
			unreachable("a Ready should not pass isPending");
		} else {
			// Then: the poll keeps its declared type
			assertType<IsExact<typeof poll, Poll<number>>>(true);
		}
	});
});

Deno.test("Poll.mapOk and mapErr return main Polls of main Results", () => {
	// Given: a ready Ok, a ready Err and a Pending, each of a Result
	/** The factor mapOk scales a success by. */
	const FACTOR = 10;

	const done: Poll<Result<number, string>> = Ready(Ok(2));
	const failed: Poll<Result<number, string>> = Ready(Err("bad"));
	const waiting: Poll<Result<number, string>> = Pending();

	// When: mapping the success of one and the error of another
	const mapped = done.mapOk((n) => n * FACTOR);
	const recovered = failed.mapErr((e) => e.length);

	// Then: both are main Polls whose Results are main, and chain
	assertInstanceOf(mapped, Poll, "mapOk should return a main Poll");
	assertType<IsExact<typeof mapped, Poll<Result<number, string>>>>(true);
	assertType<IsExact<typeof recovered, Poll<Result<number, number>>>>(true);

	assertInstanceOf(
		coreMini.union(mapped),
		Result,
		"mapOk's Poll should hold a main Result",
	);

	assertEquals(
		mapped.map((result) => result.unwrapOr(0)),
		Ready(20),
		"mapOk should map a ready Ok's success",
	);

	assertEquals(
		recovered.map((result) => result.unwrapErr()),
		Ready(3),
		"mapErr should map a ready Err's error",
	);

	assertEquals(
		waiting.mapOk((n) => n * FACTOR).isPending(),
		true,
		"mapOk should leave a Pending Pending",
	);
});

Deno.test("Poll.mapOk and mapErr exist only for a Poll of a Result", () => {
	// Given: a Poll of a number
	const plain = Ready(1);

	// When: writing mapOk and mapErr on it
	// @ts-expect-error: mapOk's this is a Poll of a Result
	const mapOk = (): unknown => plain.mapOk((n: number) => n);
	// @ts-expect-error: mapErr's this is a Poll of a Result
	const mapErr = (): unknown => plain.mapErr((e: string) => e);

	// Then: neither compiles, so neither is called
	assertEquals(
		[typeof mapOk, typeof mapErr],
		["function", "function"],
		"the misuses should exist only as uncalled functions",
	);
});

Deno.test("Poll.ready reads a main Option of a Ready poll's value", () => {
	// Given: a ready poll and a pending one
	/** The value the ready poll holds. */
	const VALUE = 7;

	const done = Ready(VALUE);
	const waiting = Pending<number>();

	// When: each is read with ready
	const fromReady = done.ready();
	const fromPending = waiting.ready();

	// Then: both are main Options, Some only for the ready poll
	assertInstanceOf(fromReady, Option, "ready() should return a main Option");

	assertEquals(
		fromReady.unwrap(),
		VALUE,
		"ready() of a Ready should be Some of its value",
	);

	assertEquals(
		fromPending.isNone(),
		true,
		"ready() of a Pending should be None",
	);
});

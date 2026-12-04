import { Panic } from "@sekhmet/primordials/panic";
import {
	assertEquals,
	assertFalse,
	assertThrows,
	unreachable,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { match, union } from "@/src/core/mini/exit.ts";
import { Pending, type Poll, Ready } from "@/src/poll/mini/core.ts";
import * as TestSubject from "@/src/poll/mini/impl.ts";
import { Err, Ok, type Result } from "@/src/result/mini/core.ts";

/** A small table of Polls of Results used for mapOk/mapErr tests. */
const RESULT_SAMPLES: Poll<Result<number, string>>[] = [
	Ready(Ok(3)),
	Ready(Err("bad")),
	Pending(),
];

Deno.test("mapOk() maps only a ready Ok", () => {
	// Given: a ready Ok, a ready Err and a Pending
	const seen: number[] = [];
	const double = (n: number): number => {
		seen.push(n);
		return n * 2;
	};

	// When: mapping each one's success value
	const mapped = RESULT_SAMPLES.map((poll) => {
		return TestSubject.mapOk(poll, double);
	});

	// Then: only the Ok changed, and the mapping ran once, on its value
	assertEquals(
		mapped,
		[Ready(Ok(6)), Ready(Err("bad")), Pending()],
		"mapOk should map a ready Ok and leave a ready Err and a Pending alone",
	);

	assertEquals(seen, [3], "the mapping should run once, on the Ok's value");
});

Deno.test("mapErr() maps only a ready Err", () => {
	// Given: a ready Ok, a ready Err and a Pending
	const seen: string[] = [];
	const length = (e: string): number => {
		seen.push(e);
		return e.length;
	};

	// When: mapping each one's error value
	const mapped = RESULT_SAMPLES.map((poll) => {
		return TestSubject.mapErr(poll, length);
	});

	// Then: only the Err changed, and the mapping ran once, on its error
	assertEquals(
		mapped,
		[Ready(Ok(3)), Ready(Err(3)), Pending()],
		"mapErr should map a ready Err and leave a ready Ok and a Pending alone",
	);

	assertEquals(
		seen,
		["bad"],
		"the mapping should run once, on the Err's error",
	);
});

Deno.test("mapOk() and mapErr() type their results", () => {
	// Given: a Poll of a Result
	/** The Ok's success, stringified by mapOk. */
	const SUCCESS = 1;

	const poll: Poll<Result<number, string>> = Ready(Ok(SUCCESS));

	// When: mapping the success and the error types
	const okMapped = TestSubject.mapOk(poll, String);
	const errMapped = TestSubject.mapErr(poll, (e) => e.length);

	// Then: each changes only its own side of the Result
	assertType<IsExact<typeof okMapped, Poll<Result<string, string>>>>(true);
	assertType<IsExact<typeof errMapped, Poll<Result<number, number>>>>(true);

	assertEquals(
		okMapped,
		Ready(Ok(String(SUCCESS))),
		"mapOk should change a ready Ok's success type",
	);
});

Deno.test("mapOk() obeys the functor laws", async (t) => {
	await t.step("identity: mapOk(p, id) ≡ p", () => {
		for (const [index, p] of RESULT_SAMPLES.entries()) {
			// Given: a Poll of a Result

			// When: mapping with the identity
			const subject = TestSubject.mapOk(p, (n) => n);

			// Then: it is unchanged
			assertEquals(
				subject,
				p,
				`mapOk with the identity should leave sample ${index} unchanged`,
			);
		}
	});

	await t.step("composition: mapOk(mapOk(p, f), g) ≡ mapOk(p, g ∘ f)", () => {
		const f = (n: number): number => n + 1;
		const g = (n: number): string => `${n}`;
		for (const [index, p] of RESULT_SAMPLES.entries()) {
			// Given: a Poll of a Result and two mappings

			// When: mapping in two steps versus one
			const twoSteps = TestSubject.mapOk(TestSubject.mapOk(p, f), g);
			const oneStep = TestSubject.mapOk(p, (n) => g(f(n)));

			// Then: both agree
			assertEquals(
				twoSteps,
				oneStep,
				`mapOk in two steps should agree with one composed step for sample ${index}`,
			);
		}
	});
});

const SAMPLES: Poll<number>[] = [Ready(0), Ready(4), Ready(-1), Pending()];

Deno.test("isReady() and isPending() are complementary", () => {
	for (const [index, p] of SAMPLES.entries()) {
		// Given: a poll p

		// When: checking both predicates
		const ready = TestSubject.isReady(p);
		const pending = TestSubject.isPending(p);

		// Then: exactly one holds
		assertEquals(
			ready,
			!pending,
			`exactly one of isReady and isPending should hold for sample ${index}`,
		);
	}
});

Deno.test("isReady() identifies Ready", () => {
	// Given: one poll of each variant

	// When: checking readiness

	// Then: only Ready is ready
	assertEquals(TestSubject.isReady(Ready(1)), true, "a Ready should be ready");

	assertEquals(
		TestSubject.isReady(Pending()),
		false,
		"a Pending should not be ready",
	);
});

Deno.test("isReady() narrows to the Ready variant and keeps T", async (t) => {
	await t.step("a match after the guard needs only the Ready arm", () => {
		// Given: a Poll typed as either variant
		/** The Ready's payload, read through the narrowed match. */
		const PAYLOAD = 42;

		const poll: Poll<number> = Ready(PAYLOAD);

		// When: guarding it with isReady()
		if (TestSubject.isReady(poll)) {
			// Then: only the Ready arm is required
			const value = match(poll)({ Ready: (n) => n });

			assertEquals(
				value,
				PAYLOAD,
				"the narrowed Ready should match with a Ready arm alone",
			);
		} else {
			unreachable("a Ready should pass isReady");
		}
	});

	await t.step("an unguarded match needs the Pending arm too", () => {
		// Given: a Poll typed as either variant
		/** The Ready's payload, returned by the Ready arm. */
		const PAYLOAD = 42;

		const poll: Poll<number> = Ready(PAYLOAD);

		// When: matching it with only a Ready arm
		// @ts-expect-error: the Pending arm is missing
		const value = match(poll)({ Ready: (n: number) => n });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			PAYLOAD,
			"the rejected match should still run the Ready arm at runtime",
		);
	});

	await t.step("the guarded poll is still a Poll<T>", () => {
		// Given: a Poll typed as either variant
		/** The Ready's payload. */
		const PAYLOAD = 42;

		const poll: Poll<number> = Ready(PAYLOAD);

		// When: guarding it with isReady()
		if (TestSubject.isReady(poll)) {
			// Then: it is still assignable to Poll<number>
			const same: Poll<number> = poll;

			assertEquals(
				same,
				Ready(PAYLOAD),
				"the narrowed Ready should still be the same Poll<number>",
			);
		} else {
			unreachable("a Ready should pass isReady");
		}
	});

	await t.step("the guarded payload is exactly T", () => {
		// Given: a Poll typed as either variant
		/** The Ready's payload, read back after the guard. */
		const PAYLOAD = 42;

		const poll: Poll<number> = Ready(PAYLOAD);

		// When: guarding it with isReady() and reading its value
		if (TestSubject.isReady(poll)) {
			const value = union(poll);

			// Then: the value is a number, not number | undefined
			assertType<IsExact<typeof value, number>>(true);

			assertEquals(
				value,
				PAYLOAD,
				"the narrowed Ready's value should be its payload",
			);
		} else {
			unreachable("a Ready should pass isReady");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a Poll typed as either variant
		const poll: Poll<number> = Pending();

		// When: the guard fails
		if (TestSubject.isReady(poll)) {
			unreachable("a Pending should not pass isReady");
		} else {
			// Then: the poll keeps its declared type
			assertType<IsExact<typeof poll, Poll<number>>>(true);
		}
	});
});

Deno.test("isPending() narrows to the Pending variant and to Poll<never>", async (t) => {
	await t.step("a match after the guard needs only the Pending arm", () => {
		// Given: a Poll typed as either variant
		/** What the Pending arm returns. */
		const LABEL = "pending";

		const poll: Poll<number> = Pending();

		// When: guarding it with isPending()
		if (TestSubject.isPending(poll)) {
			// Then: only the Pending arm is required
			const label = match(poll)({ Pending: () => LABEL });

			assertEquals(
				label,
				LABEL,
				"the narrowed Pending should match with a Pending arm alone",
			);
		} else {
			unreachable("a Pending should pass isPending");
		}
	});

	await t.step("an unguarded match needs the Ready arm too", () => {
		// Given: a Poll typed as either variant
		/** What the Pending arm returns. */
		const LABEL = "pending";

		const poll: Poll<number> = Pending();

		// When: matching it with only a Pending arm
		// @ts-expect-error: the Ready arm is missing
		const label = match(poll)({ Pending: () => LABEL });

		// Then: the match is rejected at compile time
		assertEquals(
			label,
			LABEL,
			"the rejected match should still run the Pending arm at runtime",
		);
	});

	await t.step("the guarded poll is a Poll of any type", () => {
		// Given: a Poll typed as either variant
		const poll: Poll<number> = Pending();

		// When: guarding it with isPending()
		if (TestSubject.isPending(poll)) {
			// Then: it is assignable to a Poll of an unrelated type
			const other: Poll<string> = poll;

			assertEquals(
				other,
				Pending(),
				"the narrowed Pending should fit a Poll of an unrelated type",
			);
		} else {
			unreachable("a Pending should pass isPending");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a Poll typed as either variant
		const poll: Poll<number> = Ready(42);

		// When: the guard fails
		if (TestSubject.isPending(poll)) {
			unreachable("a Ready should not pass isPending");
		} else {
			// Then: the poll keeps its declared type
			assertType<IsExact<typeof poll, Poll<number>>>(true);
		}
	});
});

Deno.test("map() transforms Ready and preserves Pending", async (t) => {
	await t.step("Ready", () => {
		// Given: Ready(2)

		// When: mapping
		const subject = TestSubject.map(Ready(2), (n) => n * 3);

		// Then: Ready(6)
		assertEquals(subject, Ready(6), "map should transform a Ready's value");
	});

	await t.step("Pending never calls the mapping", () => {
		// Given: Pending and a tracking mapping
		const poll: Poll<number> = Pending();
		let called = false;

		// When: mapping
		const subject = TestSubject.map(poll, (n) => {
			called = true;
			return n;
		});

		// Then: still Pending
		assertEquals(subject, Pending(), "a Pending should map to Pending");

		assertFalse(called, "map should not call the mapping on a Pending");
	});
});

Deno.test("map() obeys the functor laws", async (t) => {
	const f = (n: number) => n + 1;
	const g = (n: number) => `${n}`;

	await t.step("identity", () => {
		for (const [index, p] of SAMPLES.entries()) {
			// Given: a poll p

			// When: mapping with identity
			const subject = TestSubject.map(p, (x) => x);

			// Then: p is unchanged
			assertEquals(
				subject,
				p,
				`map with the identity should leave sample ${index} unchanged`,
			);
		}
	});

	await t.step("composition", () => {
		for (const [index, p] of SAMPLES.entries()) {
			// Given: a poll p

			// When: mapping in two steps versus once
			const twoSteps = TestSubject.map(TestSubject.map(p, f), g);
			const oneStep = TestSubject.map(p, (x) => g(f(x)));

			// Then: both agree
			assertEquals(
				twoSteps,
				oneStep,
				`map in two steps should agree with one composed step for sample ${index}`,
			);
		}
	});
});

Deno.test("expectReady() returns the value of Ready", () => {
	// Given: a Ready Poll
	/** The Ready's payload, returned by expectReady. */
	const PAYLOAD = 42;

	const poll: Poll<number> = Ready(PAYLOAD);

	// When: calling expectReady() with a custom message
	const subject = TestSubject.expectReady(poll, "should be ready");

	// Then: the Ready value is returned, typed as T
	assertEquals(subject, PAYLOAD, "expectReady should give a Ready's value");
	assertType<IsExact<typeof subject, number>>(true);
});

Deno.test("expectReady() throws with the custom message for Pending", () => {
	// Given: a Pending Poll
	/** expectReady's custom panic message. */
	const MESSAGE = "custom error message";

	const poll = Pending<number>();

	// When: calling expectReady() on Pending

	// Then: it panics with the custom message
	assertThrows(
		() => TestSubject.expectReady(poll, MESSAGE),
		Panic,
		MESSAGE,
		"expectReady should panic on a Pending with its custom message",
	);
});

Deno.test("expectReady() works with different value types", () => {
	// Given: Ready Polls of different value types
	/** expectReady's message, unused since every Poll is Ready. */
	const MESSAGE = "msg";

	const stringPoll = Ready("hello");
	const objectPoll = Ready({ key: "value" });
	const arrayPoll = Ready([1, 2, 3]);

	// When: calling expectReady() on each Poll

	// Then: each Ready value is returned
	assertEquals(
		TestSubject.expectReady(stringPoll, MESSAGE),
		"hello",
		"expectReady should give a Ready string",
	);

	assertEquals(
		TestSubject.expectReady(objectPoll, MESSAGE),
		{ key: "value" },
		"expectReady should give a Ready object",
	);

	assertEquals(
		TestSubject.expectReady(arrayPoll, MESSAGE),
		[1, 2, 3],
		"expectReady should give a Ready array",
	);
});

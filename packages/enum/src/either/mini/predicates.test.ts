import { assert, assertEquals, assertFalse, unreachable } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { match, union } from "@/src/core/mini/exit.ts";
import { type Either, Left, Right } from "@/src/either/mini/core.ts";
import * as TestSubject from "@/src/either/mini/predicates.ts";

Deno.test("isLeft() and isRight() are complementary", async (t) => {
	const cases: [string, Either<number, string>, boolean][] = [
		["Left", Left(1), true],
		["Right", Right("a"), false],
	];

	for (const [label, value, expectLeft] of cases) {
		await t.step(label, () => {
			// Given: an Either of a known variant

			// When: checking both predicates
			const isLeft = TestSubject.isLeft(value);
			const isRight = TestSubject.isRight(value);

			// Then: exactly one holds
			assertEquals(
				isLeft,
				expectLeft,
				`isLeft should hold only for a Left (${label})`,
			);

			assertEquals(
				isRight,
				!expectLeft,
				`isRight should hold exactly when isLeft doesn't (${label})`,
			);
		});
	}
});

Deno.test("isLeft() and isRight() narrow variant and type parameters", async (t) => {
	await t.step("isLeft", () => {
		// Given: an Either typed as either side
		/** The Left's value, read through the narrowed Either. */
		const VALUE = 1;

		const value: Either<number, string> = Left(VALUE);

		// When: guarding on isLeft
		assert(TestSubject.isLeft(value), "a Left should pass isLeft");

		// Then: the value reads directly and the right side is never
		const inner = union(value);
		assertType<IsExact<typeof inner, number>>(true);
		const widened: Either<number, boolean> = value;

		assertEquals(
			widened,
			Left(VALUE),
			"the narrowed Left should widen to any right side unchanged",
		);
	});

	await t.step("isRight", () => {
		// Given: an Either typed as either side
		/** The Right's value, read through the narrowed Either. */
		const VALUE = "a";

		const value: Either<number, string> = Right(VALUE);

		// When: guarding on isRight
		assert(TestSubject.isRight(value), "a Right should pass isRight");

		// Then: the value reads directly and the left side is never
		const inner = union(value);
		assertType<IsExact<typeof inner, string>>(true);
		const widened: Either<boolean, string> = value;

		assertEquals(
			widened,
			Right(VALUE),
			"the narrowed Right should widen to any left side unchanged",
		);
	});
});

Deno.test("isLeftAnd() requires Left and a passing predicate", async (t) => {
	await t.step("Left and predicate passes", () => {
		// Given: Left(42)
		/** The predicate holds only for a value over this. */
		const THRESHOLD = 40;

		/** A value over {@linkcode THRESHOLD}. */
		const OVER = 42;

		const value = Left(OVER);

		// When: checking with a passing predicate
		const subject = TestSubject.isLeftAnd(value, (n) => n > THRESHOLD);

		// Then: true
		assert(subject, "a Left whose value passes should satisfy isLeftAnd");
	});

	await t.step("Left and predicate fails", () => {
		// Given: Left(1)
		/** The predicate holds only for a value over this. */
		const THRESHOLD = 40;

		/** A value under {@linkcode THRESHOLD}. */
		const UNDER = 1;

		const value = Left(UNDER);

		// When: checking with a failing predicate
		const subject = TestSubject.isLeftAnd(value, (n) => n > THRESHOLD);

		// Then: false
		assertFalse(
			subject,
			"a Left whose value fails should not satisfy isLeftAnd",
		);
	});

	await t.step("Right never calls the predicate", () => {
		// Given: a Right and a tracking predicate
		const value: Either<number, string> = Right("a");
		let called = false;

		// When: checking it
		const subject = TestSubject.isLeftAnd(value, () => {
			called = true;
			return true;
		});

		// Then: false, and the predicate was not consulted
		assertFalse(subject, "a Right should never satisfy isLeftAnd");

		assertFalse(called, "isLeftAnd should not call the predicate on a Right");
	});

	await t.step("type guard narrows the left value", () => {
		// Given: a Left of unknown
		const value: Either<unknown, number> = Left("hello");

		// When: checking with a string guard
		assert(
			TestSubject.isLeftAnd(value, (v): v is string => typeof v === "string"),
			"a Left of a string should pass a string guard",
		);

		// Then: only a Left arm is needed, and it holds a string
		const shout = match(value)({ Left: (v) => v.toUpperCase() });

		assertEquals(
			shout,
			"HELLO",
			"the narrowed Either should match with a Left arm alone",
		);
	});
});

Deno.test("isRightAnd() requires Right and a passing predicate", async (t) => {
	await t.step("Right and predicate passes", () => {
		// Given: Right("abc")
		/** The Right's text, whose length the predicate checks. */
		const TEXT = "abc";

		/** The length the predicate requires. */
		const LENGTH = 3;

		const value = Right(TEXT);

		// When: checking with a passing predicate
		const subject = TestSubject.isRightAnd(value, (s) => s.length === LENGTH);

		// Then: true
		assert(subject, "a Right whose value passes should satisfy isRightAnd");
	});

	await t.step("Left never calls the predicate", () => {
		// Given: a Left and a tracking predicate
		const value: Either<number, string> = Left(1);
		let called = false;

		// When: checking it
		const subject = TestSubject.isRightAnd(value, () => {
			called = true;
			return true;
		});

		// Then: false, and the predicate was not consulted
		assertFalse(subject, "a Left should never satisfy isRightAnd");

		assertFalse(called, "isRightAnd should not call the predicate on a Left");
	});

	await t.step("type guard narrows the right value", () => {
		// Given: a Right of a union
		/** The Timeout's duration, read through the narrowed Either. */
		const MS = 5;

		type Timeout = { ms: number };
		const value: Either<number, Error | Timeout> = Right({ ms: MS });

		// When: checking with a Timeout guard
		assert(
			TestSubject.isRightAnd(value, (e): e is Timeout => "ms" in e),
			"a Right of a Timeout should pass a Timeout guard",
		);

		// Then: only a Right arm is needed, and it holds a Timeout
		const ms = match(value)({ Right: (e) => e.ms });

		assertEquals(
			ms,
			MS,
			"the narrowed Either should match with a Right arm alone",
		);
	});
});

Deno.test("isLeftOr() and isRightOr() pass their own side", async (t) => {
	const short = (s: string): boolean => s.length < 3;
	const positive = (n: number): boolean => n > 0;
	const cases: [string, Either<number, string>, boolean, boolean][] = [
		["Left passing", Left(1), true, true],
		["Left failing", Left(-1), true, false],
		["Right passing", Right("ab"), true, true],
		["Right failing", Right("abc"), false, true],
	];

	for (const [label, value, leftOr, rightOr] of cases) {
		await t.step(label, () => {
			// Given: an Either and a predicate per side

			// When: checking isLeftOr and isRightOr
			const subjects = [
				TestSubject.isLeftOr(value, short),
				TestSubject.isRightOr(value, positive),
			];

			// Then: each is true on its own side, else the predicate decides
			assertEquals(
				subjects,
				[leftOr, rightOr],
				`each should hold on its own side, else the predicate should decide (${label})`,
			);
		});
	}
});

Deno.test("isLeftOr() and isRightOr() don't narrow", async (t) => {
	await t.step("isLeftOr", () => {
		// Given: a Right whose value passes the predicate
		/** The Right's text, short enough to pass the predicate. */
		const TEXT = "ab";

		const value: Either<number, string> = Right(TEXT);

		// When: isLeftOr holds
		if (!TestSubject.isLeftOr(value, (s) => s.length < 3)) {
			unreachable("a Right whose value passes should satisfy isLeftOr");
		}

		// Then: the value may still be Right, so it isn't a Left-only Either
		// @ts-expect-error: isLeftOr is not a type guard
		const narrowed: Either<number, never> = value;

		assertEquals(
			narrowed,
			Right(TEXT),
			"a Right that passes isLeftOr should still be the Right",
		);
	});

	await t.step("isRightOr", () => {
		// Given: a Left whose value passes the predicate
		/** The Left's value, positive so it passes the predicate. */
		const VALUE = 1;

		const value: Either<number, string> = Left(VALUE);

		// When: isRightOr holds
		if (!TestSubject.isRightOr(value, (n) => n > 0)) {
			unreachable("a Left whose value passes should satisfy isRightOr");
		}

		// Then: the value may still be Left, so it isn't a Right-only Either
		// @ts-expect-error: isRightOr is not a type guard
		const narrowed: Either<never, string> = value;

		assertEquals(
			narrowed,
			Left(VALUE),
			"a Left that passes isRightOr should still be the Left",
		);
	});
});

Deno.test("a failed boolean-predicate isLeftAnd()/isRightAnd() keeps both sides", async (t) => {
	await t.step("isLeftAnd", () => {
		// Given: a Left whose value fails the predicate
		/** The Left's value, under the predicate's threshold. */
		const VALUE = 1;

		/** The predicate holds only for a value over this. */
		const THRESHOLD = 40;

		const value: Either<number, string> = Left(VALUE);

		// When: isLeftAnd fails
		if (TestSubject.isLeftAnd(value, (n) => n > THRESHOLD)) {
			unreachable("a Left whose value fails should not satisfy isLeftAnd");
		}

		// Then: the else branch is still the whole Either, not never
		assertType<IsExact<typeof value, Either<number, string>>>(true);

		assertEquals(
			union(value),
			VALUE,
			"a Left that fails isLeftAnd should still be the same Left",
		);
	});

	await t.step("isRightAnd", () => {
		// Given: a Right whose value fails the predicate
		/** The Right's text, too long to pass the predicate. */
		const TEXT = "abc";

		const value: Either<number, string> = Right(TEXT);

		// When: isRightAnd fails
		if (TestSubject.isRightAnd(value, (s) => s.length < 3)) {
			unreachable("a Right whose value fails should not satisfy isRightAnd");
		}

		// Then: the else branch is still the whole Either, not never
		assertType<IsExact<typeof value, Either<number, string>>>(true);

		assertEquals(
			union(value),
			TEXT,
			"a Right that fails isRightAnd should still be the same Right",
		);
	});
});

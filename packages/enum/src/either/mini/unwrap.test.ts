import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/primordials/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { type Either, Left, Right } from "@/src/either/mini/core.ts";
import * as TestSubject from "@/src/either/mini/unwrap.ts";

/** The value the Left holds. */
const LEFT_VALUE = 2;

const left: Either<number, string> = Left(LEFT_VALUE);
const right: Either<number, string> = Right("abc");

Deno.test("leftOr() and rightOr() fall back on the other side", () => {
	// Given: a Left and a Right
	/** What leftOr gives a Right. */
	const LEFT_FALLBACK = 0;

	/** What rightOr gives a Left. */
	const RIGHT_FALLBACK = "none";

	// When: taking each side with a fallback
	const values = [
		TestSubject.leftOr(left, LEFT_FALLBACK),
		TestSubject.leftOr(right, LEFT_FALLBACK),
		TestSubject.rightOr(left, RIGHT_FALLBACK),
		TestSubject.rightOr(right, RIGHT_FALLBACK),
	];

	// Then: the side's value if present, else the fallback
	assertEquals(
		values,
		[2, LEFT_FALLBACK, RIGHT_FALLBACK, "abc"],
		"each should give its side's value if present, else the fallback",
	);
});

Deno.test("leftOrElse() and rightOrElse() compute from the other side", () => {
	// Given: a Left, a Right and a call log
	const calls: string[] = [];
	const toLeft = (s: string): number => {
		calls.push(`toLeft ${s}`);
		return s.length;
	};
	const toRight = (n: number): string => {
		calls.push(`toRight ${n}`);
		return String(n);
	};

	// When: taking each side with a computed fallback
	const values = [
		TestSubject.leftOrElse(left, toLeft),
		TestSubject.leftOrElse(right, toLeft),
		TestSubject.rightOrElse(left, toRight),
		TestSubject.rightOrElse(right, toRight),
	];

	// Then: the fallback ran only on the other side, with its value
	assertEquals(
		values,
		[2, 3, "2", "abc"],
		"each should give its side's value if present, else one computed from the other side",
	);

	assertEquals(
		calls,
		["toLeft abc", "toRight 2"],
		"each fallback should run only on the other side, with that side's value",
	);
});

Deno.test("unwrapLeft() and expectLeft() panic on a Right", async (t) => {
	await t.step("Left", () => {
		// Given: a Left
		/** expectLeft's custom panic message. */
		const MESSAGE = "should be left";

		// When: unwrapping its left side
		const values = [
			TestSubject.unwrapLeft(left),
			TestSubject.expectLeft(left, MESSAGE),
		];

		// Then: its value
		assertEquals(
			values,
			[2, 2],
			"unwrapLeft and expectLeft should both give a Left's value",
		);
	});

	await t.step("Right", () => {
		// Given: a Right
		/** expectLeft's custom panic message. */
		const MESSAGE = "should be left";

		// When: unwrapping its left side

		// Then: it panics, with the custom message for expectLeft
		assertThrows(
			() => TestSubject.unwrapLeft(right),
			Panic,
			"Either unwrapLeft failed!",
			"unwrapLeft should panic on a Right",
		);

		assertThrows(
			() => TestSubject.expectLeft(right, MESSAGE),
			Panic,
			MESSAGE,
			"expectLeft should panic on a Right with its custom message",
		);
	});
});

Deno.test("unwrapRight() and expectRight() panic on a Left", async (t) => {
	await t.step("Right", () => {
		// Given: a Right
		/** expectRight's custom panic message. */
		const MESSAGE = "should be right";

		// When: unwrapping its right side
		const values = [
			TestSubject.unwrapRight(right),
			TestSubject.expectRight(right, MESSAGE),
		];

		// Then: its value
		assertEquals(
			values,
			["abc", "abc"],
			"unwrapRight and expectRight should both give a Right's value",
		);
	});

	await t.step("Left", () => {
		// Given: a Left
		/** expectRight's custom panic message. */
		const MESSAGE = "should be right";

		// When: unwrapping its right side

		// Then: it panics, with an issue holding the Either as the cause
		const thrown = assertThrows(
			() => TestSubject.unwrapRight(left),
			Panic,
			"Either unwrapRight failed!",
			"unwrapRight should panic on a Left",
		);

		const cause = readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			code(cause),
			"enum/UnexpectedVariant",
			"the issue's code should say the variant was unexpected",
		);

		assertEquals(
			value(cause),
			{ expected: ["Right"], actual: left, cause: LEFT_VALUE },
			"the issue should hold the kind expected, the Left, and its value as the cause",
		);

		assertThrows(
			() => TestSubject.expectRight(left, MESSAGE),
			Panic,
			MESSAGE,
			"expectRight should panic on a Left with its custom message",
		);
	});
});

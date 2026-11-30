import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as TestSubject from "@/src/either/mini/combinators.ts";
import { type Either, Left, Right } from "@/src/either/mini/core.ts";
import { None, type Option, Some } from "@/src/option/mini/core.ts";
import { Err, Ok, type Result } from "@/src/result/mini/core.ts";

const left: Either<number, string> = Left(2);
const right: Either<number, string> = Right("abc");

Deno.test("left() and right() project a side into an Option", () => {
	// Given: a Left and a Right

	// When: projecting each side
	const projections = [
		TestSubject.left(left),
		TestSubject.left(right),
		TestSubject.right(left),
		TestSubject.right(right),
	];

	// Then: Some on the matching side, None on the other
	assertEquals(
		projections,
		[Some(2), None(), None(), Some("abc")],
		"each projection should be Some on its own side and None on the other",
	);
});

Deno.test("leftAnd() and rightAnd() replace their own side", () => {
	// Given: replacement Eithers
	/** The replacement Left's value. */
	const REPLACEMENT_LEFT = true;

	/** The replacement Right's value. */
	const REPLACEMENT_RIGHT = false;

	const otherLeft: Either<boolean, string> = Left(REPLACEMENT_LEFT);
	const otherRight: Either<number, boolean> = Right(REPLACEMENT_RIGHT);

	// When: chaining each side
	const results = [
		TestSubject.leftAnd(left, otherLeft),
		TestSubject.leftAnd(right, otherLeft),
		TestSubject.rightAnd(left, otherRight),
		TestSubject.rightAnd(right, otherRight),
	];

	// Then: the matching side is replaced; the other passes through
	assertEquals(
		results,
		[Left(REPLACEMENT_LEFT), Right("abc"), Left(2), Right(REPLACEMENT_RIGHT)],
		"each combinator should replace its own side and pass the other through",
	);
});

Deno.test("leftAndThen() chains on a Left only", () => {
	// Given: a chain that may switch sides, and a call log
	/** An odd Left, which the chain switches to a Right. */
	const ODD = 3;

	let calls = 0;
	const halve = (n: number): Either<number, string> => {
		calls += 1;
		return n % 2 === 0 ? Left(n / 2) : Right(`odd: ${n}`);
	};

	// When: chaining a Left, an odd Left and a Right
	const results = [
		TestSubject.leftAndThen(left, halve),
		TestSubject.leftAndThen(Left(ODD), halve),
		TestSubject.leftAndThen(right, halve),
	];

	// Then: the Lefts ran the chain; the Right passed through untouched
	assertEquals(
		results,
		[Left(1), Right(`odd: ${ODD}`), Right("abc")],
		"an even Left should be halved, an odd Left switched, and a Right passed through",
	);

	assertEquals(
		calls,
		2,
		"the chain should run once per Left, never on a Right",
	);
});

Deno.test("rightAndThen() chains on a Right only", () => {
	// Given: a chain that may switch sides
	/** What the chain gives an empty Right, switching it to a Left. */
	const EMPTY_LENGTH = 0;

	const measure = (s: string): Either<number, boolean> => {
		return s.length > 0 ? Right(true) : Left(EMPTY_LENGTH);
	};

	// When: chaining a Right, an empty Right and a Left
	const results = [
		TestSubject.rightAndThen(right, measure),
		TestSubject.rightAndThen(Right(""), measure),
		TestSubject.rightAndThen(left, measure),
	];

	// Then: the Rights ran the chain; the Left passed through
	assertEquals(
		results,
		[Right(true), Left(EMPTY_LENGTH), Left(2)],
		"a non-empty Right should stay Right, an empty one switch, and a Left pass through",
	);
});

Deno.test("factorNone() pulls a shared None out", () => {
	// Given: Eithers of Options
	/** The value in the Left's Some. */
	const LEFT_VALUE = 1;

	/** The value in the Right's Some. */
	const RIGHT_VALUE = "a";

	type Side = Either<Option<number>, Option<string>>;
	const cases: Side[] = [
		Left(Some(LEFT_VALUE)),
		Right(Some(RIGHT_VALUE)),
		Left(None()),
	];

	// When: factoring out the None
	const results = cases.map(TestSubject.factorNone);

	// Then: present values keep their side; an empty Option is None
	assertEquals(
		results,
		[Some(Left(LEFT_VALUE)), Some(Right(RIGHT_VALUE)), None()],
		"a Some should keep its side inside a Some, and a None should come out as None",
	);
	assertType<IsExact<(typeof results)[number], Option<Either<number, string>>>>(
		true,
	);
});

Deno.test("factorErr() pulls a shared error out", () => {
	// Given: Eithers of Results sharing an error type
	/** The Left's success value. */
	const LEFT_VALUE = 1;

	/** The Right's error, the shared error type. */
	const ERROR = "bad";

	type Side = Either<Result<number, string>, Result<boolean, string>>;
	const cases: Side[] = [
		Left(Ok(LEFT_VALUE)),
		Right(Ok(true)),
		Right(Err(ERROR)),
	];

	// When: factoring out the error
	const results = cases.map(TestSubject.factorErr);

	// Then: successes keep their side; an error is the Err
	assertEquals(
		results,
		[Ok(Left(LEFT_VALUE)), Ok(Right(true)), Err(ERROR)],
		"an Ok should keep its side inside an Ok, and an Err should come out as the Err",
	);
	assertType<
		IsExact<(typeof results)[number], Result<Either<number, boolean>, string>>
	>(true);
});

Deno.test("factorOk() pulls a shared success out, keeping error sources apart", () => {
	// Given: Eithers of Results sharing a success type
	/** The Left's success, the shared success type. */
	const SUCCESS = 1;

	/** The Left's error, kept on the Left of the factored error. */
	const LEFT_ERROR = "parse";

	type Side = Either<Result<number, string>, Result<number, Error>>;
	const error = new Error("io");
	const cases: Side[] = [
		Left(Ok(SUCCESS)),
		Left(Err(LEFT_ERROR)),
		Right(Err(error)),
	];

	// When: factoring out the success value
	const results = cases.map(TestSubject.factorOk);

	// Then: a success is Ok; each error keeps its side
	assertEquals(
		results,
		[Ok(SUCCESS), Err(Left(LEFT_ERROR)), Err(Right(error))],
		"an Ok should come out as the Ok, and each Err should keep its side",
	);
	assertType<
		IsExact<(typeof results)[number], Result<number, Either<string, Error>>>
	>(true);
});

Deno.test("factorFirst() and factorSecond() pull a shared element out", () => {
	// Given: Eithers of pairs sharing one element
	/** The element both sides of each pair share. */
	const SHARED = "id";

	/** The Right pair's other element. */
	const FIRST_REST = true;

	/** The Left pair's other element. */
	const SECOND_REST = 1;

	const first: Either<[string, number], [string, boolean]> = Right([
		SHARED,
		FIRST_REST,
	]);
	const second: Either<[number, string], [boolean, string]> = Left([
		SECOND_REST,
		SHARED,
	]);

	// When: factoring out the shared element
	const [shared, rest] = TestSubject.factorFirst(first);
	const [rest2, shared2] = TestSubject.factorSecond(second);

	// Then: the shared element comes out; the rest keeps its side
	assertEquals(
		[shared, rest],
		[SHARED, Right(FIRST_REST)],
		"factorFirst should pull the first element out and keep the rest on the Right",
	);

	assertEquals(
		[rest2, shared2],
		[Left(SECOND_REST), SHARED],
		"factorSecond should pull the second element out and keep the rest on the Left",
	);
});

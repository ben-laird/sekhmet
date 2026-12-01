import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { match } from "@/src/core/mini/exit.ts";
import { isolate } from "@/src/core/mini/isolate.ts";
import { Err, Ok } from "@/src/result/mini/core.ts";
import * as TestSubject from "./combinators.ts";
import { None, type Option, Some } from "./core.ts";

Deno.test("iter() yields value for Some", () => {
	// Given: an Option with a Some variant containing a value
	/** The value the Some holds, which iter() should yield. */
	const VALUE = 42;

	const option = Some(VALUE);

	// When: iterating over the Option
	const values = [...TestSubject.iter(option)];

	// Then: the value is yielded as a single element
	assertEquals(values, [VALUE], "iter() of a Some should yield its value once");
});

Deno.test("iter() yields nothing for None", () => {
	// Given: an Option with a None variant
	const option = None<number>();

	// When: iterating over the Option
	const values = [...TestSubject.iter(option)];

	// Then: no values are yielded
	assertEquals(values, [], "iter() of a None should yield nothing");
});

Deno.test("iter() can be used in for-of loop", () => {
	// Given: an Option with a Some variant
	/** The value the Some holds, which the loop should see. */
	const VALUE = "hello";

	const option = Some(VALUE);
	let count = 0;
	let value = "";

	// When: using iter() in a for-of loop
	for (const v of TestSubject.iter(option)) {
		count++;
		value = v;
	}

	// Then: the loop iterates exactly once with the correct value
	assertEquals(count, 1, "a for-of over a Some should run exactly once");

	assertEquals(value, VALUE, "a for-of over a Some should see its value");
});

Deno.test("and() returns second option when first is Some", () => {
	// Given: two Options, both with Some variants
	/** The second Option's value, which and() should return. */
	const SECOND = "hello";

	const optionA = Some(10);
	const optionB = Some(SECOND);

	// When: calling and() to combine them
	const subject = TestSubject.and(optionA, optionB);

	// Then: the second option's value is returned
	const result = match(subject)({
		Some: (value) => value,
		None: () => null,
	});

	assertEquals(result, SECOND, "and() of two Somes should be the second Some");
});

Deno.test("and() returns None when first is None", () => {
	// Given: first Option is None, second is Some
	const optionA = None<number>();
	const optionB = Some("hello");

	// When: calling and() to combine them
	const subject = TestSubject.and(optionA, optionB);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"and() with a None first should be None",
	);
});

Deno.test("and() propagates None from second option", () => {
	// Given: first Option is Some, second is None
	const optionA = Some(10);
	const optionB = None<string>();

	// When: calling and() to combine them
	const subject = TestSubject.and(optionA, optionB);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"and() with a None second should be None",
	);
});

Deno.test("andThen() calls function when first is Some", () => {
	// Given: an Option with a Some variant
	/** The value the Some holds. */
	const VALUE = 10;

	/** {@linkcode VALUE} doubled, which the function should produce. */
	const DOUBLED = 20;

	const option = Some(VALUE);

	// When: calling andThen() with a transformation function
	const subject = TestSubject.andThen(option, (x) => Some(x * 2));

	// Then: the function is applied and the transformed value is returned
	const result = match(subject)({
		Some: (value) => value,
		None: () => -1,
	});

	assertEquals(
		result,
		DOUBLED,
		"andThen() of a Some should be the function's Option",
	);
});

Deno.test("andThen() returns None when first is None", () => {
	// Given: an Option with a None variant
	const option = None<number>();

	// When: calling andThen() with a transformation function
	const subject = TestSubject.andThen(option, (x) => Some(x * 2));

	// Then: None is returned without calling the function
	assertEquals(
		isolate(subject, "None"),
		true,
		"andThen() of a None should be None",
	);
});

Deno.test("andThen() can return None from function", () => {
	// Given: an Option with a Some variant
	const option = Some(10);

	// When: calling andThen() with a function that returns None
	const subject = TestSubject.andThen(option, () => None());

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"andThen() of a Some should be None when the function returns None",
	);
});

Deno.test("andThen() is not called when first is None", () => {
	// Given: an Option with a None variant and a flag to track function calls
	const option = None<number>();
	let called = false;

	// When: calling andThen() with a function
	TestSubject.andThen(option, () => {
		called = true;
		return Some(0);
	});

	// Then: the function is not called
	assertEquals(
		called,
		false,
		"andThen() of a None should not call the function",
	);
});

Deno.test("filter() keeps value that passes predicate", () => {
	// Given: an Option with a Some variant that satisfies a predicate
	/** The threshold the predicate's value must exceed. */
	const THRESHOLD = 5;

	/** A value over {@linkcode THRESHOLD}, so the predicate passes. */
	const VALUE = 10;

	const option = Some(VALUE);

	// When: calling filter() with a predicate
	const subject = TestSubject.filter(option, (x) => x > THRESHOLD);

	// Then: the value is kept and returned
	const result = match(subject)({
		Some: (value) => value,
		None: () => -1,
	});

	assertEquals(
		result,
		VALUE,
		"filter() should keep a Some whose value passes the predicate",
	);
});

Deno.test("filter() returns None for value that fails predicate", () => {
	// Given: an Option with a Some variant that does not satisfy a predicate
	/** The threshold the predicate's value must exceed. */
	const THRESHOLD = 5;

	/** A value under {@linkcode THRESHOLD}, so the predicate fails. */
	const VALUE = 3;

	const option = Some(VALUE);

	// When: calling filter() with a predicate
	const subject = TestSubject.filter(option, (x) => x > THRESHOLD);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"filter() should turn a Some whose value fails the predicate into None",
	);
});

Deno.test("filter() returns None when option is None", () => {
	// Given: an Option with a None variant
	const option = None<number>();

	// When: calling filter() with a predicate
	const subject = TestSubject.filter(option, (x) => x > 5);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"filter() of a None should be None",
	);
});

Deno.test("filter() works with type guards", () => {
	// Given: an Option with a Some variant containing a union type
	/** A number, which the type guard accepts. */
	const VALUE = 42;

	const option = Some<string | number>(VALUE);

	// When: calling filter() with a type guard predicate
	const subject = TestSubject.filter(
		option,
		(x): x is number => typeof x === "number",
	);

	// Then: the value passes the type guard and is returned
	const result = match(subject)({
		Some: (value) => value,
		None: () => -1,
	});

	assertEquals(
		result,
		VALUE,
		"filter() should keep a Some whose value passes the type guard",
	);
});

Deno.test("or() returns first when it is Some", () => {
	// Given: two Options, both with Some variants
	/** The first Option's value, which or() should return. */
	const FIRST = 10;

	const optionA = Some(FIRST);
	const optionB = Some(20);

	// When: calling or() to combine them
	const subject = TestSubject.or(optionA, optionB);

	// Then: the first option's value is returned
	const result = match(subject)({
		Some: (value) => value,
		None: () => -1,
	});

	assertEquals(result, FIRST, "or() with a Some first should be the first");
});

Deno.test("or() returns second when first is None", () => {
	// Given: first Option is None, second is Some
	/** The second Option's value, which or() should return. */
	const SECOND = 20;

	const optionA = None<number>();
	const optionB = Some(SECOND);

	// When: calling or() to combine them
	const subject = TestSubject.or(optionA, optionB);

	// Then: the second option's value is returned
	const result = match(subject)({
		Some: (value) => value,
		None: () => -1,
	});

	assertEquals(result, SECOND, "or() with a None first should be the second");
});

Deno.test("or() returns None when both are None", () => {
	// Given: two Options, both with None variants
	const optionA = None<number>();
	const optionB = None<number>();

	// When: calling or() to combine them
	const subject = TestSubject.or(optionA, optionB);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"or() of two Nones should be None",
	);
});

Deno.test("orElse() returns first when it is Some", () => {
	// Given: an Option with a Some variant and a flag to track function calls
	/** The Some's value, which orElse() should keep. */
	const VALUE = 10;

	const option = Some(VALUE);
	let called = false;

	// When: calling orElse() with a fallback function
	const subject = TestSubject.orElse(option, () => {
		called = true;
		return Some(20);
	});

	// Then: the original value is returned and the function is not called
	const result = match(subject)({
		Some: (value) => value,
		None: () => -1,
	});

	assertEquals(result, VALUE, "orElse() of a Some should keep the Some");

	assertEquals(
		called,
		false,
		"orElse() of a Some should not call the fallback",
	);
});

Deno.test("orElse() calls function when first is None", () => {
	// Given: an Option with a None variant
	/** The value the fallback's Some holds. */
	const FALLBACK = 20;

	const option = None<number>();

	// When: calling orElse() with a fallback function
	const subject = TestSubject.orElse(option, () => Some(FALLBACK));

	// Then: the function is called and its result is returned
	const result = match(subject)({
		Some: (value) => value,
		None: () => -1,
	});

	assertEquals(
		result,
		FALLBACK,
		"orElse() of a None should be the fallback's Option",
	);
});

Deno.test("orElse() can return None from function", () => {
	// Given: an Option with a None variant
	const option = None<number>();

	// When: calling orElse() with a function that returns None
	const subject = TestSubject.orElse(option, () => None());

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"orElse() of a None should be None when the fallback returns None",
	);
});

Deno.test("zip() combines two Some values", () => {
	// Given: two Options, both with Some variants
	/** The first Option's value. */
	const FIRST = 10;

	/** The second Option's value. */
	const SECOND = "hello";

	const optionA = Some(FIRST);
	const optionB = Some(SECOND);

	// When: calling zip() to combine them
	const subject = TestSubject.zip(optionA, optionB);

	// Then: a tuple of both values is returned
	const result = match(subject)({
		Some: (tuple) => tuple,
		None: () => null,
	});

	assertEquals(
		result,
		[FIRST, SECOND],
		"zip() of two Somes should be Some of both values as a pair",
	);
});

Deno.test("zip() returns None when first is None", () => {
	// Given: first Option is None, second is Some
	const optionA = None<number>();
	const optionB = Some("hello");

	// When: calling zip() to combine them
	const subject = TestSubject.zip(optionA, optionB);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"zip() with a None first should be None",
	);
});

Deno.test("zip() returns None when second is None", () => {
	// Given: first Option is Some, second is None
	const optionA = Some(10);
	const optionB = None<string>();

	// When: calling zip() to combine them
	const subject = TestSubject.zip(optionA, optionB);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"zip() with a None second should be None",
	);
});

Deno.test("zip() returns None when both are None", () => {
	// Given: two Options, both with None variants
	const optionA = None<number>();
	const optionB = None<string>();

	// When: calling zip() to combine them
	const subject = TestSubject.zip(optionA, optionB);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"zip() of two Nones should be None",
	);
});

Deno.test("zipWith() combines and transforms two Some values", () => {
	// Given: two Options, both with Some variants
	/** The first Option's value. */
	const FIRST = 10;

	/** The second Option's value. */
	const SECOND = 5;

	const optionA = Some(FIRST);
	const optionB = Some(SECOND);

	// When: calling zipWith() with a combining function
	const subject = TestSubject.zipWith(optionA, optionB, (a, b) => a + b);

	// Then: the values are combined using the function
	const result = match(subject)({
		Some: (value) => value,
		None: () => -1,
	});

	assertEquals(
		result,
		FIRST + SECOND,
		"zipWith() of two Somes should be Some of the combined value",
	);
});

Deno.test("zipWith() returns None when first is None", () => {
	// Given: first Option is None, second is Some
	const optionA = None<number>();
	const optionB = Some(5);

	// When: calling zipWith() with a combining function
	const subject = TestSubject.zipWith(optionA, optionB, (a, b) => a + b);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"zipWith() with a None first should be None",
	);
});

Deno.test("zipWith() returns None when second is None", () => {
	// Given: first Option is Some, second is None
	const optionA = Some(10);
	const optionB = None<number>();

	// When: calling zipWith() with a combining function
	const subject = TestSubject.zipWith(optionA, optionB, (a, b) => a + b);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"zipWith() with a None second should be None",
	);
});

Deno.test("coalesce() returns value for Some", () => {
	// Given: an Option with a Some variant
	/** The Some's value, which wins over the sentinel. */
	const VALUE = 42;

	const option = Some(VALUE);

	// When: calling coalesce() with a sentinel value
	const subject = TestSubject.coalesce(option, 0);

	// Then: the Some value is returned
	assertEquals(subject, VALUE, "coalesce() of a Some should return its value");
});

Deno.test("coalesce() returns sentinel for None", () => {
	// Given: an Option with a None variant
	/** The sentinel coalesce() is given, which a None should return. */
	const SENTINEL = 999;

	const option = None<number>();

	// When: calling coalesce() with a sentinel value
	const subject = TestSubject.coalesce(option, SENTINEL);

	// Then: the sentinel value is returned
	assertEquals(
		subject,
		SENTINEL,
		"coalesce() of a None should return the sentinel",
	);
});

Deno.test("coalesce() can work with different types", () => {
	// Given: an Option with a None variant
	const option = None<string>();

	// When: calling coalesce() with a sentinel value of a different type
	const subject = TestSubject.coalesce(option, null);

	// Then: the sentinel value is returned
	assertEquals(
		subject,
		null,
		"coalesce() of a None should return a sentinel of another type",
	);
});

Deno.test("unzip() splits tuple Some into two Some values", () => {
	// Given: an Option with a Some variant containing a tuple
	/** The pair's first element. */
	const FIRST = 42;

	/** The pair's second element. */
	const SECOND = "hello";

	const option = Some<[number, string]>([FIRST, SECOND]);

	// When: calling unzip() to split the tuple
	const [first, second] = TestSubject.unzip(option);

	// Then: two Some values are returned with the tuple elements
	const firstValue = match(first)({
		Some: (value) => value,
		None: () => -1,
	});

	const secondValue = match(second)({
		Some: (value) => value,
		None: () => null,
	});

	assertEquals(
		firstValue,
		FIRST,
		"unzip() of a Some pair should give Some of its first element first",
	);

	assertEquals(
		secondValue,
		SECOND,
		"unzip() of a Some pair should give Some of its second element second",
	);
});

Deno.test("unzip() returns two None values for None", () => {
	// Given: an Option with a None variant
	const option = None<[number, string]>();

	// When: calling unzip() to split it
	const [first, second] = TestSubject.unzip(option);

	// Then: two None values are returned
	assertEquals(
		isolate(first, "None"),
		true,
		"unzip() of a None should give None first",
	);

	assertEquals(
		isolate(second, "None"),
		true,
		"unzip() of a None should give None second",
	);
});

Deno.test("flatten() unwraps nested Some", () => {
	// Given: an Option with a nested Some variant
	/** The inner Some's value, which flatten() should surface. */
	const VALUE = 42;

	const option = Some(Some(VALUE));

	// When: calling flatten() to unwrap it
	const subject = TestSubject.flatten(option);

	// Then: the inner value is returned
	const result = match(subject)({
		Some: (value) => value,
		None: () => -1,
	});

	assertEquals(result, VALUE, "flatten() of Some(Some(x)) should be Some(x)");
});

Deno.test("flatten() returns None for Some(None)", () => {
	// Given: an Option with a Some variant containing None
	const option = Some(None<number>());

	// When: calling flatten() to unwrap it
	const subject = TestSubject.flatten(option);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"flatten() of Some(None) should be None",
	);
});

Deno.test("flatten() returns None for None", () => {
	// Given: an Option with a None variant
	const option = None<ReturnType<typeof Some<number>>>();

	// When: calling flatten() to unwrap it
	const subject = TestSubject.flatten(option);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"flatten() of None should be None",
	);
});

Deno.test("transpose() maps None to Ok(None)", () => {
	// Given: an Option with a None variant over a Result
	const option = None<ReturnType<typeof Ok<number, string>>>();

	// When: calling transpose()
	const subject = TestSubject.transpose(option);

	// Then: an Ok containing None is returned
	const inner = match(subject)({
		Ok: (value) => value,
		Err: () => Some(-1),
	});

	assertEquals(
		isolate(inner, "None"),
		true,
		"transpose() of None should be Ok(None)",
	);
});

Deno.test("transpose() maps Some(Ok(x)) to Ok(Some(x))", () => {
	// Given: an Option containing a successful Result
	/** The Ok's value, which should end up in Ok(Some(…)). */
	const VALUE = 5;

	const option = Some(Ok<number, string>(VALUE));

	// When: calling transpose()
	const subject = TestSubject.transpose(option);

	// Then: an Ok containing Some of the value is returned
	const value = match(subject)({
		Ok: (inner) => {
			return match(inner)({
				Some: (x) => x,
				None: () => -1,
			});
		},
		Err: () => -2,
	});

	assertEquals(
		value,
		VALUE,
		"transpose() of Some(Ok(x)) should be Ok(Some(x))",
	);
});

Deno.test("transpose() maps Some(Err(e)) to Err(e)", () => {
	// Given: an Option containing a failed Result
	/** The Err's error, which transpose() should propagate. */
	const ERROR = "fail";

	const option = Some(Err<number, string>(ERROR));

	// When: calling transpose()
	const subject = TestSubject.transpose(option);

	// Then: the error is propagated as an Err
	const error = match(subject)({
		Ok: () => "not an error",
		Err: (err) => err,
	});

	assertEquals(error, ERROR, "transpose() of Some(Err(e)) should be Err(e)");
});

Deno.test("and() takes a union of Options, whose values it doesn't use", () => {
	// Given: an Option of one of two values
	const either = (first: boolean): Option<number> | Option<Date> => {
		return first ? Some(1) : Some(new Date(0));
	};

	// When: following it
	const followed = TestSubject.and(either(true), Some("b"));

	// Then: the next one's value is the result's
	assertType<IsExact<typeof followed, Option<string>>>(true);

	assertEquals(followed, Some("b"), "a Some should be followed");
});

import { Panic } from "@sekhmet/primordials/panic";
import { assertEquals, assertThrows } from "@std/assert";
import { None, Some } from "./core.ts";
import * as TestSubject from "./unwrap.ts";

Deno.test("expect() returns value for Some", () => {
	// Given: an Option with Some variant containing a value
	/** The value the Some holds, which expect() should return. */
	const VALUE = 42;

	const option = Some(VALUE);

	// When: calling expect() with a custom message
	const subject = TestSubject.expect(option, "should have value");

	// Then: the unwrapped value is returned
	assertEquals(subject, VALUE, "expect() of a Some should return its value");
});

Deno.test("expect() throws with custom message for None", () => {
	// Given: an Option with None variant
	/** The message expect() is given, which its panic should carry. */
	const MESSAGE = "custom error message";

	const option = None<number>();

	// When: calling expect() on None

	// Then: it panics with the custom message
	assertThrows(
		() => TestSubject.expect(option, MESSAGE),
		Panic,
		MESSAGE,
		"expect() of a None should throw with the given message",
	);
});

Deno.test("expect() works with different value types", () => {
	// Given: Options containing different value types
	/** The string the first Some holds. */
	const STRING = "hello";

	const stringOption = Some(STRING);
	const objectOption = Some({ key: "value" });
	const arrayOption = Some([1, 2, 3]);

	// When: calling expect() on each Option

	// Then: each unwrapped value is returned with correct type
	assertEquals(
		TestSubject.expect(stringOption, "msg"),
		STRING,
		"expect() of a Some string should return the string",
	);

	assertEquals(
		TestSubject.expect(objectOption, "msg"),
		{ key: "value" },
		"expect() of a Some object should return the object",
	);

	assertEquals(
		TestSubject.expect(arrayOption, "msg"),
		[1, 2, 3],
		"expect() of a Some array should return the array",
	);
});

Deno.test("unwrap() returns value for Some", () => {
	// Given: an Option with Some variant
	/** The value the Some holds, which unwrap() should return. */
	const VALUE = 42;

	const option = Some(VALUE);

	// When: calling unwrap()
	const subject = TestSubject.unwrap(option);

	// Then: the value is returned
	assertEquals(subject, VALUE, "unwrap() of a Some should return its value");
});

Deno.test("unwrap() throws with default message for None", () => {
	// Given: an Option with None variant
	const option = None<number>();

	// When: calling unwrap() on None

	// Then: it panics with default message
	assertThrows(
		() => TestSubject.unwrap(option),
		Panic,
		"Option unwrap failed!",
		"unwrap() of a None should throw with the default message",
	);
});

Deno.test("unwrap() works with different value types", () => {
	// Given: Options containing different value types
	/** The string the first Some holds. */
	const STRING = "hello";

	/** The number the second Some holds. */
	const NUMBER = 123;

	const stringOption = Some(STRING);
	const numberOption = Some(NUMBER);
	const boolOption = Some(true);

	// When: calling unwrap() on each Option

	// Then: each value is returned with correct type
	assertEquals(
		TestSubject.unwrap(stringOption),
		STRING,
		"unwrap() of a Some string should return the string",
	);

	assertEquals(
		TestSubject.unwrap(numberOption),
		NUMBER,
		"unwrap() of a Some number should return the number",
	);

	assertEquals(
		TestSubject.unwrap(boolOption),
		true,
		"unwrap() of a Some boolean should return the boolean",
	);
});

Deno.test("unwrapOr() returns value for Some", () => {
	// Given: an Option with Some variant
	/** The value the Some holds, which wins over the default. */
	const VALUE = 42;

	const option = Some(VALUE);

	// When: calling unwrapOr() with a default value
	const subject = TestSubject.unwrapOr(option, 0);

	// Then: the wrapped value is returned instead of the default
	assertEquals(
		subject,
		VALUE,
		"unwrapOr() of a Some should return its value, not the default",
	);
});

Deno.test("unwrapOr() returns default value for None", () => {
	// Given: an Option with None variant
	/** The default unwrapOr() is given, which a None should return. */
	const DEFAULT = 999;

	const option = None<number>();

	// When: calling unwrapOr() with a default value
	const subject = TestSubject.unwrapOr(option, DEFAULT);

	// Then: the default value is returned
	assertEquals(
		subject,
		DEFAULT,
		"unwrapOr() of a None should return the default",
	);
});

Deno.test("unwrapOr() works with different types", () => {
	// Given: None Options with different type parameters
	/** The string default, which the string None should return. */
	const STRING_DEFAULT = "default";

	const stringNone = None<string>();
	const numberNone = None<number>();
	const objectNone = None<{ key: string }>();

	// When: calling unwrapOr() with type-appropriate defaults

	// Then: each default value is returned
	assertEquals(
		TestSubject.unwrapOr(stringNone, STRING_DEFAULT),
		STRING_DEFAULT,
		"unwrapOr() of a None string should return the string default",
	);

	assertEquals(
		TestSubject.unwrapOr(numberNone, 0),
		0,
		"unwrapOr() of a None number should return the number default",
	);

	assertEquals(
		TestSubject.unwrapOr(objectNone, { key: STRING_DEFAULT }),
		{ key: STRING_DEFAULT },
		"unwrapOr() of a None object should return the object default",
	);
});

Deno.test("unwrapOr() default value is eagerly evaluated", () => {
	// Given: an Option with Some variant
	// Note: unwrapOr evaluates the default value eagerly, unlike unwrapOrElse
	/** The value the Some holds, which wins over the default. */
	const VALUE = 42;

	const option = Some(VALUE);

	// When: calling unwrapOr() with a default value
	const subject = TestSubject.unwrapOr(option, 0);

	// Then: the wrapped value is returned (default is still evaluated eagerly)
	assertEquals(
		subject,
		VALUE,
		"unwrapOr() of a Some should return its value even with a default given",
	);
});

Deno.test("unwrapOrElse() returns the value for Some without calling the fallback", () => {
	// Given: an Option with Some variant, and a fallback that counts its calls
	/** The value the Some holds, which wins over the fallback. */
	const VALUE = 42;

	const option = Some(VALUE);
	let calls = 0;

	// When: calling unwrapOrElse()
	const subject = TestSubject.unwrapOrElse(option, () => {
		calls += 1;
		return 0;
	});

	// Then: the wrapped value is returned and the fallback never ran
	assertEquals(
		subject,
		VALUE,
		"unwrapOrElse() of a Some should return its value",
	);

	assertEquals(
		calls,
		0,
		"unwrapOrElse() of a Some should never call the fallback",
	);
});

Deno.test("unwrapOrElse() computes the fallback for None", () => {
	// Given: an Option with None variant
	/** The value the fallback computes, which a None should return. */
	const FALLBACK = 7;

	const option = None<number>();

	// When: calling unwrapOrElse() with a fallback
	const subject = TestSubject.unwrapOrElse(option, () => FALLBACK);

	// Then: the fallback's value is returned
	assertEquals(
		subject,
		FALLBACK,
		"unwrapOrElse() of a None should return the fallback's value",
	);
});

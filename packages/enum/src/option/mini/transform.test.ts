import { assertEquals } from "@std/assert";
import { match } from "@/src/core/mini/exit.ts";
import { isolate } from "@/src/core/mini/isolate.ts";
import { None, Some } from "./core.ts";
import * as TestSubject from "./transform.ts";

Deno.test("map() transforms Some value", () => {
	// Given: an Option with Some variant containing a number
	/** The value the Some holds. */
	const VALUE = 10;

	/** {@linkcode VALUE} doubled, which the mapping should produce. */
	const DOUBLED = 20;

	const option = Some(VALUE);

	// When: calling map() to transform the value
	const subject = TestSubject.map(option, (x) => x * 2);

	// Then: the transformed value is returned in Some
	const result = match(subject)({
		Some: (value) => value,
		None: () => -1,
	});

	assertEquals(
		result,
		DOUBLED,
		"map() of a Some should be Some of the mapped value",
	);
});

Deno.test("map() preserves None", () => {
	// Given: an Option with None variant
	const option = None<number>();

	// When: calling map() with a transformation
	const subject = TestSubject.map(option, (x) => x * 2);

	// Then: the result is still None
	assertEquals(
		isolate(subject, "None"),
		true,
		"map() of a None should stay None",
	);
});

Deno.test("map() can change type", () => {
	// Given: an Option containing a number
	/** The number the Some holds, which the mapping formats. */
	const VALUE = 42;

	const option = Some(VALUE);

	// When: calling map() to transform to a different type
	const subject = TestSubject.map(option, (x) => `Number: ${x}`);

	// Then: the result contains a string value
	const result = match(subject)({
		Some: (value) => value,
		None: () => "",
	});

	assertEquals(
		result,
		`Number: ${VALUE}`,
		"map() should be able to map a Some number to a Some string",
	);
});

Deno.test("inspect() calls inspector on Some", () => {
	// Given: an Option with Some variant and a tracker variable
	/** The value the Some holds, which the inspector should see. */
	const VALUE = 5;

	const option = Some(VALUE);
	let inspected = 0;

	// When: calling inspect() with an inspector function
	const subject = TestSubject.inspect(option, (value) => {
		inspected = value;
	});

	// Then: the inspector is called with the value and the original Option is returned
	assertEquals(
		inspected,
		VALUE,
		"inspect() of a Some should call the inspector with its value",
	);

	assertEquals(subject, option, "inspect() should return the Option unchanged");
});

Deno.test("inspect() returns original Option", () => {
	// Given: an Option with Some variant
	const option = Some(5);

	// When: calling inspect() with a no-op inspector
	const subject = TestSubject.inspect(option, () => {});

	// Then: the original Option is returned unchanged
	assertEquals(
		subject,
		option,
		"inspect() of a Some should return the Option unchanged",
	);
});

Deno.test("inspect() does not call inspector on None", () => {
	// Given: an Option with None variant and a tracker variable
	const option = None<number>();
	let called = false;

	// When: calling inspect() with an inspector function
	TestSubject.inspect(option, () => {
		called = true;
	});

	// Then: the inspector is not called
	assertEquals(
		called,
		false,
		"inspect() of a None should not call the inspector",
	);
});

Deno.test("inspectNone() calls inspector on None", () => {
	// Given: an Option with None variant and a tracker variable
	const option = None<number>();
	let called = false;

	// When: calling inspectNone() with an inspector function
	TestSubject.inspectNone(option, () => {
		called = true;
	});

	// Then: the inspector is called
	assertEquals(
		called,
		true,
		"inspectNone() of a None should call the inspector",
	);
});

Deno.test("inspectNone() does not call inspector on Some", () => {
	// Given: an Option with Some variant and a tracker variable
	const option = Some(5);
	let called = false;

	// When: calling inspectNone() with an inspector function
	const subject = TestSubject.inspectNone(option, () => {
		called = true;
	});

	// Then: the inspector is not called and the Option is returned unchanged
	assertEquals(
		called,
		false,
		"inspectNone() of a Some should not call the inspector",
	);

	assertEquals(
		subject,
		option,
		"inspectNone() of a Some should return the Option unchanged",
	);
});

Deno.test("inspectNone() returns original Option", () => {
	// Given: an Option with None variant
	const option = None<number>();

	// When: calling inspectNone() with a no-op inspector
	const subject = TestSubject.inspectNone(option, () => {});

	// Then: the original Option is returned unchanged
	assertEquals(
		subject,
		option,
		"inspectNone() of a None should return the Option unchanged",
	);
});

Deno.test("mapOr() with object syntax transforms Some value", () => {
	// Given: an Option with Some variant containing a number
	/** The value the Some holds. */
	const VALUE = 10;

	/** {@linkcode VALUE} doubled, which the mapping should produce. */
	const DOUBLED = 20;

	const option = Some(VALUE);

	// When: calling mapOr() with object syntax to transform the value
	const subject = TestSubject.mapOr(option, {
		defaultValue: 0,
		mapping: (x) => x * 2,
	});

	// Then: the transformed value is returned
	assertEquals(
		subject,
		DOUBLED,
		"mapOr() of a Some should return the mapped value",
	);
});

Deno.test("mapOr() with object syntax returns default for None", () => {
	// Given: an Option with None variant
	/** The default mapOr() is given, which a None should return. */
	const DEFAULT = 999;

	const option = None<number>();

	// When: calling mapOr() with object syntax and a default value
	const subject = TestSubject.mapOr(option, {
		defaultValue: DEFAULT,
		mapping: (x) => x * 2,
	});

	// Then: the default value is returned
	assertEquals(subject, DEFAULT, "mapOr() of a None should return the default");
});

Deno.test("mapOr() with positional args transforms Some value", () => {
	// Given: an Option with Some variant containing a number
	/** The value the Some holds. */
	const VALUE = 10;

	/** {@linkcode VALUE} doubled, which the mapping should produce. */
	const DOUBLED = 20;

	const option = Some(VALUE);

	// When: calling mapOr() with positional args to transform the value
	const subject = TestSubject.mapOr(option, 0, (x) => x * 2);

	// Then: the transformed value is returned
	assertEquals(
		subject,
		DOUBLED,
		"mapOr() of a Some should return the mapped value",
	);
});

Deno.test("mapOr() with positional args returns default for None", () => {
	// Given: an Option with None variant
	/** The default mapOr() is given, which a None should return. */
	const DEFAULT = 999;

	const option = None<number>();

	// When: calling mapOr() with positional args and a default value
	const subject = TestSubject.mapOr(option, DEFAULT, (x) => x * 2);

	// Then: the default value is returned
	assertEquals(subject, DEFAULT, "mapOr() of a None should return the default");
});

Deno.test("mapOr() can change type", () => {
	// Given: an Option containing a number
	/** The number the Some holds, which the mapping formats. */
	const VALUE = 42;

	const option = Some(VALUE);

	// When: calling mapOr() to transform to a different type
	const subject = TestSubject.mapOr(option, "default", (x) => `Number: ${x}`);

	// Then: the result is a string value
	assertEquals(
		subject,
		`Number: ${VALUE}`,
		"mapOr() should be able to map a Some number to a string",
	);
});

Deno.test("mapOrElse() with object syntax transforms Some value", () => {
	// Given: an Option with Some variant containing a number
	/** The value the Some holds. */
	const VALUE = 10;

	/** {@linkcode VALUE} doubled, which the Some handler should produce. */
	const DOUBLED = 20;

	const option = Some(VALUE);

	// When: calling mapOrElse() with object syntax to transform the value
	const subject = TestSubject.mapOrElse(option, {
		None: () => 0,
		Some: (x) => x * 2,
	});

	// Then: the transformed value is returned
	assertEquals(
		subject,
		DOUBLED,
		"mapOrElse() of a Some should return the Some handler's value",
	);
});

Deno.test("mapOrElse() with object syntax calls None handler", () => {
	// Given: an Option with None variant
	/** What the None handler returns. */
	const FALLBACK = 999;

	const option = None<number>();

	// When: calling mapOrElse() with object syntax and a None handler
	const subject = TestSubject.mapOrElse(option, {
		None: () => FALLBACK,
		Some: (x) => x * 2,
	});

	// Then: the None handler result is returned
	assertEquals(
		subject,
		FALLBACK,
		"mapOrElse() of a None should return the None handler's value",
	);
});

Deno.test("mapOrElse() with positional args transforms Some value", () => {
	// Given: an Option with Some variant containing a number
	/** The value the Some holds. */
	const VALUE = 10;

	/** {@linkcode VALUE} doubled, which the Some handler should produce. */
	const DOUBLED = 20;

	const option = Some(VALUE);

	// When: calling mapOrElse() with positional args to transform the value
	const subject = TestSubject.mapOrElse(
		option,
		() => 0,
		(x) => x * 2,
	);

	// Then: the transformed value is returned
	assertEquals(
		subject,
		DOUBLED,
		"mapOrElse() of a Some should return the Some handler's value",
	);
});

Deno.test("mapOrElse() with positional args calls None handler", () => {
	// Given: an Option with None variant
	/** What the None handler returns. */
	const FALLBACK = 999;

	const option = None<number>();

	// When: calling mapOrElse() with positional args and a None handler
	const subject = TestSubject.mapOrElse(
		option,
		() => FALLBACK,
		(x) => x * 2,
	);

	// Then: the None handler result is returned
	assertEquals(
		subject,
		FALLBACK,
		"mapOrElse() of a None should return the None handler's value",
	);
});

Deno.test("mapOrElse() None handler is lazy", () => {
	// Given: an Option with Some variant and a tracker variable
	const option = Some(10);
	let called = false;

	// When: calling mapOrElse() with a None handler that sets the tracker
	TestSubject.mapOrElse(
		option,
		() => {
			called = true;
			return 0;
		},
		(x) => x * 2,
	);

	// Then: the None handler is not called (lazy evaluation)
	assertEquals(
		called,
		false,
		"mapOrElse() of a Some should never call the None handler",
	);
});

import { assertEquals } from "@std/assert";
import { match, unionKinds } from "@/src/core/mini/exit.ts";
import { isolate } from "@/src/core/mini/isolate.ts";
import { None, Some } from "./core.ts";
import * as TestSubject from "./mutation.ts";

Deno.test("insert() sets value in None", () => {
	// Given: an Option with None variant
	/** The value inserted, which the Option should then hold. */
	const INSERTED = 42;

	const option = None<number>();

	// When: calling insert() with a value
	const returned = TestSubject.insert(option, INSERTED);

	// Then: the value is returned and the option is mutated to Some
	assertEquals(returned, INSERTED, "insert() should return the inserted value");

	assertEquals(
		isolate(option, "Some"),
		true,
		"insert() should turn a None into a Some",
	);

	const value = match(option)({
		Some: (v) => v,
		None: () => -1,
	});

	assertEquals(
		value,
		INSERTED,
		"after insert() the Option should hold the inserted value",
	);
});

Deno.test("insert() overwrites value in Some", () => {
	// Given: an Option with Some variant containing a value
	/** The value inserted, which replaces the Some's old one. */
	const INSERTED = 42;

	const option = Some(10);

	// When: calling insert() with a new value
	const returned = TestSubject.insert(option, INSERTED);

	// Then: the new value is returned and the option is mutated to contain it
	assertEquals(returned, INSERTED, "insert() should return the inserted value");

	const value = match(option)({
		Some: (v) => v,
		None: () => -1,
	});

	assertEquals(
		value,
		INSERTED,
		"insert() into a Some should overwrite its old value",
	);
});

Deno.test("insert() mutates the original option", () => {
	// Given: an Option with None variant
	/** The value inserted, which the Option should then hold. */
	const INSERTED = "hello";

	const option = None<string>();

	// When: calling insert() with a value
	TestSubject.insert(option, INSERTED);

	// Then: the original option is mutated to Some with the inserted value
	assertEquals(
		unionKinds(option),
		"Some",
		"insert() should turn the original None into a Some",
	);

	const value = match(option)({
		Some: (v) => v,
		None: () => "",
	});

	assertEquals(
		value,
		INSERTED,
		"the original Option should hold the inserted value",
	);
});

Deno.test("getOrInsert() returns existing value for Some", () => {
	// Given: an Option with Some variant containing a value
	/** The value the Some already holds, which getOrInsert() keeps. */
	const EXISTING = 10;

	const option = Some(EXISTING);

	// When: calling getOrInsert() with a default value
	const subject = TestSubject.getOrInsert(option, 42);

	// Then: the existing value is returned and the option is unchanged
	assertEquals(
		subject,
		EXISTING,
		"getOrInsert() of a Some should return its existing value",
	);

	const value = match(option)({
		Some: (v) => v,
		None: () => -1,
	});

	assertEquals(
		value,
		EXISTING,
		"getOrInsert() of a Some should leave its value unchanged",
	);
});

Deno.test("getOrInsert() inserts and returns value for None", () => {
	// Given: an Option with None variant
	/** The default getOrInsert() is given, which a None takes. */
	const DEFAULT = 42;

	const option = None<number>();

	// When: calling getOrInsert() with a default value
	const subject = TestSubject.getOrInsert(option, DEFAULT);

	// Then: the default value is inserted, returned, and the option is mutated to Some
	assertEquals(
		subject,
		DEFAULT,
		"getOrInsert() of a None should return the default",
	);

	assertEquals(
		isolate(option, "Some"),
		true,
		"getOrInsert() should turn a None into a Some",
	);

	const value = match(option)({
		Some: (v) => v,
		None: () => -1,
	});

	assertEquals(
		value,
		DEFAULT,
		"after getOrInsert() the None should hold the default",
	);
});

Deno.test("getOrInsertWith() returns existing value for Some", () => {
	// Given: an Option with Some variant and a creator function
	/** The value the Some already holds, which getOrInsertWith() keeps. */
	const EXISTING = 10;

	const option = Some(EXISTING);
	let called = false;

	// When: calling getOrInsertWith() with the creator function
	const subject = TestSubject.getOrInsertWith(option, () => {
		called = true;
		return 42;
	});

	// Then: the existing value is returned and the creator is not called
	assertEquals(
		subject,
		EXISTING,
		"getOrInsertWith() of a Some should return its existing value",
	);

	assertEquals(
		called,
		false,
		"getOrInsertWith() of a Some should not call the creator",
	);
});

Deno.test("getOrInsertWith() calls creator and inserts for None", () => {
	// Given: an Option with None variant and a creator function
	/** The value the creator returns, which a None takes. */
	const CREATED = 42;

	const option = None<number>();
	let called = false;

	// When: calling getOrInsertWith() with the creator function
	const subject = TestSubject.getOrInsertWith(option, () => {
		called = true;
		return CREATED;
	});

	// Then: the creator is called, its value is inserted and returned, and the option is mutated to Some
	assertEquals(
		subject,
		CREATED,
		"getOrInsertWith() of a None should return the created value",
	);

	assertEquals(
		called,
		true,
		"getOrInsertWith() of a None should call the creator",
	);

	assertEquals(
		isolate(option, "Some"),
		true,
		"getOrInsertWith() should turn a None into a Some",
	);

	const value = match(option)({
		Some: (v) => v,
		None: () => -1,
	});

	assertEquals(
		value,
		CREATED,
		"after getOrInsertWith() the None should hold the created value",
	);
});

Deno.test("take() returns Some and sets original to None", () => {
	// Given: an Option with Some variant containing a value
	/** The value the Some holds, which take() should move out. */
	const VALUE = 42;

	const option = Some(VALUE);

	// When: calling take() on the option
	const subject = TestSubject.take(option);

	// Then: the value is returned as Some and the original option is mutated to None
	const takenValue = match(subject)({
		Some: (v) => v,
		None: () => -1,
	});

	assertEquals(
		takenValue,
		VALUE,
		"take() of a Some should return Some of its value",
	);

	assertEquals(
		isolate(option, "None"),
		true,
		"take() should leave the original Option None",
	);
});

Deno.test("take() returns None when original is None", () => {
	// Given: an Option with None variant
	const option = None<number>();

	// When: calling take() on the option
	const subject = TestSubject.take(option);

	// Then: None is returned and the original option remains None
	assertEquals(
		isolate(subject, "None"),
		true,
		"take() of a None should return None",
	);

	assertEquals(
		isolate(option, "None"),
		true,
		"take() of a None should leave the original None",
	);
});

Deno.test("take() mutates the original option to None", () => {
	// Given: an Option with Some variant containing a value
	const option = Some("hello");

	// When: calling take() on the option
	TestSubject.take(option);

	// Then: the original option is mutated to None
	assertEquals(
		unionKinds(option),
		"None",
		"take() should turn the original Some into a None",
	);
});

Deno.test("takeIf() takes value when predicate passes", () => {
	// Given: an Option with Some variant and a predicate that will pass
	/** The threshold the predicate's value must exceed. */
	const THRESHOLD = 5;

	/** A value over {@linkcode THRESHOLD}, so the predicate passes. */
	const VALUE = 10;

	const option = Some(VALUE);

	// When: calling takeIf() with the predicate
	const subject = TestSubject.takeIf(option, (x) => x > THRESHOLD);

	// Then: the value is returned as Some and the original option is mutated to None
	const takenValue = match(subject)({
		Some: (v) => v,
		None: () => -1,
	});

	assertEquals(
		takenValue,
		VALUE,
		"takeIf() with a passing predicate should return Some of the value",
	);

	assertEquals(
		isolate(option, "None"),
		true,
		"takeIf() with a passing predicate should leave the original None",
	);
});

Deno.test("takeIf() returns None when predicate fails", () => {
	// Given: an Option with Some variant and a predicate that will fail
	/** The threshold the predicate's value must exceed. */
	const THRESHOLD = 5;

	/** A value under {@linkcode THRESHOLD}, so the predicate fails. */
	const VALUE = 3;

	const option = Some(VALUE);

	// When: calling takeIf() with the predicate
	const subject = TestSubject.takeIf(option, (x) => x > THRESHOLD);

	// Then: None is returned and the original option remains unchanged
	assertEquals(
		isolate(subject, "None"),
		true,
		"takeIf() with a failing predicate should return None",
	);

	assertEquals(
		isolate(option, "Some"),
		true,
		"takeIf() with a failing predicate should leave the original Some",
	);

	const value = match(option)({
		Some: (v) => v,
		None: () => -1,
	});

	assertEquals(
		value,
		VALUE,
		"takeIf() with a failing predicate should leave the value in place",
	);
});

Deno.test("takeIf() returns None when original is None", () => {
	// Given: an Option with None variant and a predicate
	const option = None<number>();

	// When: calling takeIf() with the predicate
	const subject = TestSubject.takeIf(option, (x) => x > 5);

	// Then: None is returned
	assertEquals(
		isolate(subject, "None"),
		true,
		"takeIf() of a None should return None",
	);
});

Deno.test("takeIf() works with type guards", () => {
	// Given: an Option with Some variant containing a union type and a type guard predicate
	/** A number, which the type guard accepts. */
	const VALUE = 42;

	const option = Some<string | number>(VALUE);

	// When: calling takeIf() with the type guard
	const subject = TestSubject.takeIf(
		option,
		(x): x is number => typeof x === "number",
	);

	// Then: the value is returned as Some and the original option is mutated to None
	const takenValue = match(subject)({
		Some: (v) => v,
		None: () => -1,
	});

	assertEquals(
		takenValue,
		VALUE,
		"takeIf() with a passing type guard should return Some of the value",
	);

	assertEquals(
		isolate(option, "None"),
		true,
		"takeIf() with a passing type guard should leave the original None",
	);
});

Deno.test("replace() sets new value and returns old Some", () => {
	// Given: an Option with Some variant containing a value
	/** The value the Some holds before the replace. */
	const OLD = 10;

	/** The value replace() puts in. */
	const NEW = 42;

	const option = Some(OLD);

	// When: calling replace() with a new value
	const subject = TestSubject.replace(option, NEW);

	// Then: the old value is returned as Some and the option is mutated to contain the new value
	const oldValue = match(subject)({
		Some: (v) => v,
		None: () => -1,
	});

	const newValue = match(option)({
		Some: (v) => v,
		None: () => -1,
	});

	assertEquals(
		oldValue,
		OLD,
		"replace() of a Some should return Some of the old value",
	);

	assertEquals(newValue, NEW, "replace() should leave the new value in place");
});

Deno.test("replace() sets new value and returns old None", () => {
	// Given: an Option with None variant
	/** The value replace() puts in. */
	const NEW = 42;

	const option = None<number>();

	// When: calling replace() with a new value
	const subject = TestSubject.replace(option, NEW);

	// Then: None is returned and the option is mutated to Some with the new value
	assertEquals(
		isolate(subject, "None"),
		true,
		"replace() of a None should return None",
	);

	assertEquals(
		isolate(option, "Some"),
		true,
		"replace() should turn a None into a Some",
	);

	const newValue = match(option)({
		Some: (v) => v,
		None: () => -1,
	});

	assertEquals(newValue, NEW, "replace() should leave the new value in place");
});

Deno.test("replace() mutates the original option", () => {
	// Given: an Option with Some variant containing a value
	/** The value replace() puts in. */
	const NEW = "new";

	const option = Some("old");

	// When: calling replace() with a new value
	TestSubject.replace(option, NEW);

	// Then: the original option is mutated to contain the new value
	assertEquals(
		isolate(option, "Some"),
		true,
		"replace() of a Some should keep it a Some",
	);

	const value = match(option)({
		Some: (v) => v,
		None: () => "",
	});

	assertEquals(
		value,
		NEW,
		"the original Option should hold the new value after replace()",
	);
});

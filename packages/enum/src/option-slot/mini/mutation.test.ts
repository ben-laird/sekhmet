/** Writing to an option slot: what each function returns and leaves behind. */

import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { None, type Option, Some } from "@/src/option/mini/mod.ts";
import { optionSlot, state } from "./mod.ts";
import * as TestSubject from "./mutation.ts";

Deno.test("insert() fills an empty slot and returns the value", () => {
	// Given: an empty slot
	/** The value inserted, which the slot should then hold. */
	const INSERTED = 42;

	const slot = optionSlot<number>(None());

	// When: calling insert() with a value
	const returned = TestSubject.insert(slot, INSERTED);

	// Then: the value is returned and the slot holds it
	assertEquals(returned, INSERTED, "insert() should return the inserted value");

	assertEquals(
		state(slot),
		Some(INSERTED),
		"insert() should fill an empty slot",
	);
});

Deno.test("insert() replaces the value of a full slot", () => {
	// Given: a full slot
	/** The value inserted, which replaces the old one. */
	const INSERTED = 42;

	const slot = optionSlot(Some(10));

	// When: calling insert() with a new value
	const returned = TestSubject.insert(slot, INSERTED);

	// Then: the new value is returned and the slot holds it
	assertEquals(returned, INSERTED, "insert() should return the inserted value");

	assertEquals(
		state(slot),
		Some(INSERTED),
		"insert() into a full slot should replace its value",
	);
});

Deno.test("getOrInsert() returns a full slot's value", () => {
	// Given: a full slot
	/** The value the slot already holds, which getOrInsert() keeps. */
	const EXISTING = 10;

	const slot = optionSlot(Some(EXISTING));

	// When: calling getOrInsert() with another value
	const subject = TestSubject.getOrInsert(slot, 42);

	// Then: the existing value is returned and the slot is unchanged
	assertEquals(
		subject,
		EXISTING,
		"getOrInsert() of a full slot should return its value",
	);

	assertEquals(
		state(slot),
		Some(EXISTING),
		"getOrInsert() of a full slot should leave it unchanged",
	);
});

Deno.test("getOrInsert() fills an empty slot", () => {
	// Given: an empty slot
	/** The value getOrInsert() is given, which the slot takes. */
	const INSERTED = 42;

	const slot = optionSlot<number>(None());

	// When: calling getOrInsert() with a value
	const subject = TestSubject.getOrInsert(slot, INSERTED);

	// Then: the value is inserted and returned
	assertEquals(
		subject,
		INSERTED,
		"getOrInsert() of an empty slot should return the value",
	);

	assertEquals(
		state(slot),
		Some(INSERTED),
		"getOrInsert() should fill an empty slot",
	);
});

Deno.test("getOrInsert() of a helper's None() doesn't change the next one", () => {
	// Given: a helper that always returns the same None()
	const none: Option<number> = None();
	const find = (): Option<number> => none;

	// When: a slot of what it found is filled
	TestSubject.getOrInsert(optionSlot(find()), 7);

	// Then: the helper still finds nothing
	assertEquals(find(), None(), "filling a slot should not change its source");
});

Deno.test("getOrInsertWith() returns a full slot's value without calling the creator", () => {
	// Given: a full slot and a creator that counts its calls
	/** The value the slot already holds, which getOrInsertWith() keeps. */
	const EXISTING = 10;

	const slot = optionSlot(Some(EXISTING));
	let calls = 0;

	// When: calling getOrInsertWith() with the creator
	const subject = TestSubject.getOrInsertWith(slot, () => {
		calls++;
		return 42;
	});

	// Then: the existing value is returned and the creator is not called
	assertEquals(
		subject,
		EXISTING,
		"getOrInsertWith() of a full slot should return its value",
	);

	assertEquals(
		calls,
		0,
		"getOrInsertWith() of a full slot should not call the creator",
	);
});

Deno.test("getOrInsertWith() fills an empty slot with what the creator returns", () => {
	// Given: an empty slot and a creator that counts its calls
	/** The value the creator returns, which the slot takes. */
	const CREATED = 42;

	const slot = optionSlot<number>(None());
	let calls = 0;

	// When: calling getOrInsertWith() with the creator
	const subject = TestSubject.getOrInsertWith(slot, () => {
		calls++;
		return CREATED;
	});

	// Then: the creator's value is inserted and returned
	assertEquals(
		subject,
		CREATED,
		"getOrInsertWith() of an empty slot should return the created value",
	);

	assertEquals(
		calls,
		1,
		"getOrInsertWith() of an empty slot should call the creator once",
	);

	assertEquals(
		state(slot),
		Some(CREATED),
		"getOrInsertWith() should fill an empty slot",
	);
});

Deno.test("take() empties a full slot and returns what it held", () => {
	// Given: a full slot
	const held = Some(42);
	const slot = optionSlot(held);

	// When: calling take()
	const subject = TestSubject.take(slot);

	// Then: the option it held is returned and the slot is empty
	assertStrictEquals(subject, held, "take() should return the option it held");

	assertEquals(state(slot), None(), "take() should empty the slot");
});

Deno.test("take() of an empty slot returns None", () => {
	// Given: an empty slot
	const slot = optionSlot<number>(None());

	// When: calling take()
	const subject = TestSubject.take(slot);

	// Then: None is returned and the slot is still empty
	assertEquals(subject, None(), "take() of an empty slot should return None");

	assertEquals(
		state(slot),
		None(),
		"take() of an empty slot should leave it empty",
	);
});

Deno.test("a taken option doesn't change when the slot is written again", () => {
	// Given: an option taken out of a slot
	/** The value taken out. */
	const TAKEN = "ada";

	const slot = optionSlot(Some(TAKEN));
	const taken = TestSubject.take(slot);

	// When: the slot is filled again
	TestSubject.insert(slot, "grace");

	// Then: the taken option still holds its value
	assertEquals(
		taken,
		Some(TAKEN),
		"a taken option should share nothing with the slot",
	);
});

Deno.test("takeIf() takes a value that passes the predicate", () => {
	// Given: a full slot and a threshold
	/** The threshold the value must exceed. */
	const THRESHOLD = 5;

	/** A value over {@linkcode THRESHOLD}, so the predicate passes. */
	const VALUE = 10;

	const slot = optionSlot(Some(VALUE));

	// When: calling takeIf() with a boolean predicate
	const subject = TestSubject.takeIf(slot, (x) => x > THRESHOLD);

	// Then: the value is returned, with its type, and the slot is empty
	assertType<IsExact<typeof subject, Option<number>>>(true);

	assertEquals(
		subject,
		Some(VALUE),
		"takeIf() with a passing predicate should return the value",
	);

	assertEquals(
		state(slot),
		None(),
		"takeIf() with a passing predicate should empty the slot",
	);
});

Deno.test("takeIf() leaves a value that fails the predicate", () => {
	// Given: a full slot and a threshold
	/** The threshold the value must exceed. */
	const THRESHOLD = 5;

	/** A value under {@linkcode THRESHOLD}, so the predicate fails. */
	const VALUE = 3;

	const slot = optionSlot(Some(VALUE));

	// When: calling takeIf() with the predicate
	const subject = TestSubject.takeIf(slot, (x) => x > THRESHOLD);

	// Then: None is returned and the slot still holds the value
	assertEquals(
		subject,
		None(),
		"takeIf() with a failing predicate should return None",
	);

	assertEquals(
		state(slot),
		Some(VALUE),
		"takeIf() with a failing predicate should leave the slot full",
	);
});

Deno.test("takeIf() of an empty slot doesn't call the predicate", () => {
	// Given: an empty slot and a predicate that counts its calls
	const slot = optionSlot<number>(None());
	let calls = 0;

	// When: calling takeIf()
	const subject = TestSubject.takeIf(slot, () => {
		calls++;
		return true;
	});

	// Then: None is returned and the predicate never ran
	assertEquals(subject, None(), "takeIf() of an empty slot should return None");

	assertEquals(calls, 0, "takeIf() of an empty slot should not test anything");
});

Deno.test("takeIf() narrows the value by a type guard, and not by a boolean", () => {
	// Given: a slot of a union holding a number
	/** A number, which the guard accepts. */
	const VALUE = 42;

	const slot = optionSlot<string | number>(Some(VALUE));

	// When: taking with a type guard
	const subject = TestSubject.takeIf(
		slot,
		(x): x is number => typeof x === "number",
	);

	// Then: the value is narrowed and the slot, still of the union, is empty
	assertType<IsExact<typeof subject, Option<number>>>(true);

	assertEquals(
		subject,
		Some(VALUE),
		"takeIf() with a passing guard should return the value",
	);

	assertEquals(
		state(slot),
		None(),
		"takeIf() with a passing guard should empty the slot",
	);

	// When: taking with a boolean predicate
	const whole = TestSubject.takeIf(slot, (x) => x !== VALUE);

	// Then: the value keeps the slot's type
	assertType<IsExact<typeof whole, Option<string | number>>>(true);
});

Deno.test("replace() fills the slot and returns the option it held", () => {
	// Given: an empty slot
	/** The first value put in. */
	const OLD = 10;

	/** The value that replaces {@linkcode OLD}. */
	const NEW = 42;

	const slot = optionSlot<number>(None());

	// When: calling replace() twice
	const first = TestSubject.replace(slot, OLD);
	const second = TestSubject.replace(slot, NEW);

	// Then: each call returns what the slot held before it
	assertEquals(first, None(), "replace() of an empty slot should return None");

	assertEquals(
		second,
		Some(OLD),
		"replace() of a full slot should return its old value",
	);

	assertEquals(
		state(slot),
		Some(NEW),
		"replace() should leave the new value in the slot",
	);
});

Deno.test("a callback that throws leaves the slot unchanged", async (t) => {
	/** What each callback throws with. */
	const MESSAGE = "no value";

	const fail = (): never => {
		throw new Error(MESSAGE);
	};

	await t.step("getOrInsertWith()", () => {
		// Given: an empty slot
		const slot = optionSlot<number>(None());

		// When: its creator throws
		const call = () => TestSubject.getOrInsertWith(slot, fail);

		// Then: the throw propagates and the slot is still empty
		assertThrows(call, Error, MESSAGE, "the creator's throw should propagate");

		assertEquals(state(slot), None(), "the slot should still be empty");
	});

	await t.step("takeIf()", () => {
		// Given: a full slot
		const held = Some(42);
		const slot = optionSlot(held);

		// When: its predicate throws
		const call = () => TestSubject.takeIf(slot, fail);

		// Then: the throw propagates and the slot still holds its value
		assertThrows(
			call,
			Error,
			MESSAGE,
			"the predicate's throw should propagate",
		);

		assertStrictEquals(
			state(slot),
			held,
			"the slot should still hold its option",
		);
	});
});

Deno.test("getOrInsertWith() overwrites what its creator writes to the slot", () => {
	// Given: an empty slot and a creator that fills it
	/** The value the creator returns, which wins. */
	const CREATED = 1;

	const slot = optionSlot<number>(None());

	// When: the creator inserts another value before returning
	const returned = TestSubject.getOrInsertWith(slot, () => {
		TestSubject.insert(slot, 2);
		return CREATED;
	});

	// Then: the outer write wins
	assertEquals(returned, CREATED, "the created value should be returned");

	assertEquals(
		state(slot),
		Some(CREATED),
		"the created value should replace what the creator inserted",
	);
});

Deno.test("takeIf() empties the slot even if its predicate writes to it", () => {
	// Given: a full slot and a predicate that replaces the value it tests
	/** The value the predicate tests, which is the one taken. */
	const TESTED = 1;

	const slot = optionSlot(Some(TESTED));

	// When: taking with it
	const taken = TestSubject.takeIf(slot, (value) => {
		TestSubject.insert(slot, 2);
		return value === TESTED;
	});

	// Then: the tested value is returned and the slot is empty
	assertEquals(taken, Some(TESTED), "takeIf() should return what it tested");

	assertEquals(
		state(slot),
		None(),
		"takeIf() should empty the slot of what the predicate inserted",
	);
});

Deno.test("takeIf() keeps what a failing predicate writes to the slot", () => {
	// Given: a full slot and a failing predicate that replaces the value
	/** The value the predicate inserts. */
	const INSERTED = 2;

	const slot = optionSlot(Some(1));

	// When: taking with it
	const taken = TestSubject.takeIf(slot, () => {
		TestSubject.insert(slot, INSERTED);
		return false;
	});

	// Then: nothing is taken and the slot holds the predicate's value
	assertEquals(taken, None(), "a failing predicate should take nothing");

	assertEquals(
		state(slot),
		Some(INSERTED),
		"the slot should hold what the predicate inserted",
	);
});

Deno.test("undefined is a value like any other", async (t) => {
	await t.step("insert() fills the slot with it", () => {
		// Given: an empty slot
		const slot = optionSlot<number | undefined>(None());

		// When: undefined is inserted
		const returned = TestSubject.insert(slot, undefined);

		// Then: the slot is full
		assertEquals(returned, undefined, "insert() should return undefined");

		assertEquals(
			state(slot),
			Some(undefined),
			"the slot should hold undefined, not nothing",
		);
	});

	await t.step("getOrInsert() inserts it, then keeps it", () => {
		// Given: an empty slot
		const slot = optionSlot<number | undefined>(None());

		// When: undefined is inserted, and then another value offered
		const first = TestSubject.getOrInsert(slot, undefined);
		const second = TestSubject.getOrInsert(slot, 42);

		// Then: the slot holds undefined and the other value is not inserted
		assertEquals(
			[first, second],
			[undefined, undefined],
			"both calls should return the undefined the slot holds",
		);

		assertEquals(
			state(slot),
			Some(undefined),
			"the slot should still hold undefined",
		);
	});

	await t.step("take() takes it", () => {
		// Given: a slot holding undefined
		const slot = optionSlot<number | undefined>(Some(undefined));

		// When: it is taken twice
		const first = TestSubject.take(slot);
		const second = TestSubject.take(slot);

		// Then: the first take finds it and the second finds nothing
		assertEquals(first, Some(undefined), "take() should return undefined");

		assertEquals(second, None(), "the second take() should find nothing");
	});

	await t.step("takeIf() tests and takes it", () => {
		// Given: a slot holding undefined
		const slot = optionSlot<number | undefined>(Some(undefined));

		// When: it is taken if undefined
		const taken = TestSubject.takeIf(slot, (value) => value === undefined);

		// Then: it is taken and the slot is empty
		assertEquals(taken, Some(undefined), "takeIf() should return undefined");

		assertEquals(state(slot), None(), "the slot should be empty");
	});
});

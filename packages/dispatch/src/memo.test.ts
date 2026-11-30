/**
 * How `once`, the private memo behind `map`, runs its computation: on the
 * first call only, and poisoned for every later call if that first run
 * throws, like Rust's `LazyLock`.
 *
 * @module
 */

import { Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { once, POISONED_MESSAGE } from "@/src/memo.ts";

Deno.test("once runs its computation on the first call only", () => {
	// Given: a computation that counts its runs
	/** The input of the first call, the only one the computation sees. */
	const FIRST_INPUT = 1;

	/** What the computation makes of {@linkcode FIRST_INPUT}. */
	const FIRST_VALUE = 2;

	let runs = 0;
	const double = once((n: number) => {
		runs += 1;
		return n * 2;
	});

	// When: it's called three times
	const values = [double(FIRST_INPUT), double(2), double(3)];

	// Then: it ran once, and every call got the first value
	assertEquals(runs, 1, "the computation should run on the first call only");

	assertEquals(
		values,
		[FIRST_VALUE, FIRST_VALUE, FIRST_VALUE],
		"every call should get the first call's value",
	);
});

Deno.test("once is poisoned by a throw: the first caller gets it, later ones a poison panic", () => {
	// Given: a computation that throws
	/** The name of the panic a read of a poisoned memo throws. */
	const POISONED_NAME = "Panic (Poisoned)";

	const payload = new Error("mapping bug");
	let runs = 0;
	const broken = once((_: number): number => {
		runs += 1;
		throw payload;
	});

	// When: it's called, then called again
	const first = assertThrows(
		() => broken(1),
		"the first call should throw the computation's throw",
	);
	const later = assertThrows(
		() => broken(2),
		"a later call should throw a poison panic",
	);

	// Then: the first call threw the payload itself
	assert(
		first === payload,
		"the first caller should get the computation's payload unchanged",
	);

	// Then: the later call threw a poison panic caused by it
	assert(later instanceof Panic, "a later call should throw a Panic");

	assertEquals(
		later.name,
		POISONED_NAME,
		"the later call's panic should be named a poison panic",
	);

	assertEquals(
		later.message,
		POISONED_MESSAGE,
		"the poison panic should say the signal is poisoned",
	);

	assert(
		later.cause === payload,
		"the poison panic's cause should be the first throw's payload",
	);

	assertEquals(
		runs,
		1,
		"a poisoned memo should never run its computation again",
	);
});

/**
 * How `once`, the private memo behind `map`, runs its computation: on the
 * first call only, and poisoned for every later call if that first run
 * throws, like Rust's `LazyLock`.
 *
 * @module
 */

import { type Issue, readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import {
	once,
	POISONED_CODE,
	POISONED_ISSUE_MESSAGE,
	POISONED_MESSAGE,
} from "@/src/memo.ts";

/**
 * A panic's cause read as an issue, by shape, or `undefined` when it isn't
 * a `Panic` with one.
 *
 * @param thrown What a call threw
 * @returns The cause issue, or `undefined`
 */
function causeIssue(thrown: unknown): Issue<unknown> | undefined {
	if (!(thrown instanceof Panic)) return undefined;

	return readIssue(thrown.cause);
}

/**
 * The first throw a poison issue holds, its value's `cause`, read without
 * touching the throw itself.
 *
 * @param poison The poison issue
 * @returns Its value's `cause`, or `undefined` if the value has none
 */
function firstThrow(poison: Issue<unknown>): unknown {
	const info = poison.value();
	if (typeof info !== "object" || info === null) return undefined;

	return Reflect.get(info, "cause");
}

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
	/** The name of the panic a read of a poisoned memo throws: its issue's code. */
	const POISONED_NAME = "Panic (dispatch/Poisoned)";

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

	// Then: its cause is a dispatch/Poisoned issue holding the first throw
	const poison = causeIssue(later);

	assert(poison !== undefined, "the poison panic's cause should be an issue");

	assertEquals(
		poison.code(),
		POISONED_CODE,
		"the issue's code should say the memo is poisoned",
	);

	assertEquals(
		poison.message(),
		POISONED_ISSUE_MESSAGE,
		"the issue's message should be the stable poison wording",
	);

	assert(
		firstThrow(poison) === payload,
		"the issue's value should hold the first throw's payload as its cause",
	);

	assertEquals(
		runs,
		1,
		"a poisoned memo should never run its computation again",
	);
});

Deno.test("once still panics on a later call when the first throw is hostile", () => {
	// Given: a computation that throws a Proxy whose every read throws
	const hostile = new Proxy(
		{},
		{
			get: () => {
				throw new Error("hostile get");
			},
			getPrototypeOf: () => {
				throw new Error("hostile prototype");
			},
		},
	);
	const broken = once((_: number): number => {
		throw hostile;
	});

	assertThrows(
		() => broken(1),
		"the first call should throw the hostile payload",
	);

	// When: it's called again
	const later = assertThrows(
		() => broken(2),
		"a later call should still throw",
	);

	// Then: it threw a Panic whose issue holds the hostile payload untouched
	const poison = causeIssue(later);

	assert(
		poison !== undefined,
		"a later call should throw a Panic caused by an issue",
	);

	assert(
		firstThrow(poison) === hostile,
		"the issue's value should hold the hostile payload itself",
	);
});

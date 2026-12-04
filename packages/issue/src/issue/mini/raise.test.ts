/**
 * `raiseToPanic` throws a `Panic` named after the issue's code, worded with the
 * issue's message unless the caller gives one, and caused by the issue;
 * `toPanic` returns that same panic without throwing it.
 */

import { Panic } from "@sekhmet/primordials/panic";
import { getStructParams, struct } from "@sekhmet/primordials/struct";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { type Issue, issue } from "./core.ts";
import { isIssue } from "./predicates.ts";
import { raiseToPanic, toPanic } from "./raise.ts";
import { UNREADABLE_ISSUE_RAISED } from "./shape.ts";

/** The code of the issue a panic here is caused by. */
const CODE = "limits/NoRegion";

/** The issue's own message. */
const MESSAGE = "No rate limit for `eu-west`.";

/** A message of the caller's own, as enum's `expect` passes one. */
const CALLER_MESSAGE = "every region should have a rate limit";

/**
 * An issue from another copy whose params are a Proxy that refuses every
 * read.
 */
function unreadableIssue(): Issue<unknown> {
	const params = getStructParams(
		issue<unknown>({ value: 1, code: CODE, message: MESSAGE }),
	);
	const refuse = (): never => {
		throw new TypeError("no reads here");
	};

	return { [struct]: new Proxy(params, { get: refuse, has: refuse }) };
}

/** A NoRegion issue for `eu-west`. */
function noRegion(): Issue<{ readonly region: string }> {
	return issue({ value: { region: "eu-west" }, code: CODE, message: MESSAGE });
}

Deno.test("raiseToPanic() throws a Panic named after the issue's code, caused by it", () => {
	// Given: an issue
	const subject = noRegion();

	// When: it is made a panic
	const thrown = assertThrows(
		() => raiseToPanic(subject),
		Panic,
		MESSAGE,
		"raiseToPanic should throw a Panic",
	);

	// Then: the panic's name reads the code, its message is the issue's, and
	// its cause is the issue itself
	assertEquals(
		thrown.name,
		`Panic (${CODE})`,
		"the panic's name should be the issue's code",
	);

	assertEquals(
		thrown.message,
		MESSAGE,
		"the panic's message should default to the issue's",
	);

	assertStrictEquals(
		thrown.cause,
		subject,
		"the panic's cause should be the issue itself",
	);
});

Deno.test("raiseToPanic() takes the caller's message over the issue's", () => {
	// Given: an issue, and a message of the caller's own
	const subject = noRegion();

	// When: it is made a panic with that message
	const thrown = assertThrows(
		() => raiseToPanic(subject, { message: CALLER_MESSAGE }),
		Panic,
		CALLER_MESSAGE,
		"raiseToPanic should throw a Panic",
	);

	// Then: the message is the caller's, and the name and cause still come
	// from the issue
	assertEquals(
		thrown.message,
		CALLER_MESSAGE,
		"the caller's message should replace the issue's",
	);

	assertEquals(
		thrown.name,
		`Panic (${CODE})`,
		"the panic's name should still be the issue's code",
	);

	assertStrictEquals(
		thrown.cause,
		subject,
		"the panic's cause should still be the issue",
	);
});

Deno.test("raiseToPanic() reads the issue once, and throws a Panic even when it lies", () => {
	// Given: an issue whose code throws on every read after a check made its
	// one honest read
	const subject = noRegion();
	let reads = 0;
	Object.defineProperty(getStructParams(subject), "code", {
		get: (): string => {
			reads += 1;
			if (reads > 1) throw new TypeError("read twice");
			return CODE;
		},
	});
	const checked = isIssue(subject);

	// When: it is raised to a panic
	const thrown = assertThrows(
		() => raiseToPanic(subject),
		Panic,
		undefined,
		"raiseToPanic should throw a Panic, not the getter's error",
	);

	// Then: it passed the check, and the panic is unnamed and caused by it
	assertEquals(checked, true, "the first read should pass the check");

	assertEquals(
		thrown.name,
		"Panic",
		"a panic from an unreadable issue should have no name",
	);

	assertStrictEquals(
		thrown.cause,
		subject,
		"the panic's cause should still be the value it was given",
	);
});

Deno.test("raiseToPanic() words a panic from an unreadable issue by default or as asked", () => {
	// Given: an issue whose struct can't be read
	const subject = unreadableIssue();

	// When: it is raised with no message, and with the caller's
	const plain = assertThrows(
		() => raiseToPanic(subject),
		Panic,
		undefined,
		"raiseToPanic should throw a Panic",
	);
	const worded = assertThrows(
		() => raiseToPanic(subject, { message: CALLER_MESSAGE }),
		Panic,
		undefined,
		"raiseToPanic should throw a Panic",
	);

	// Then: the first says the issue couldn't be read, the second is the caller's
	assertEquals(
		plain.message,
		UNREADABLE_ISSUE_RAISED,
		"with no message, the panic should say the issue couldn't be read",
	);

	assertEquals(
		worded.message,
		CALLER_MESSAGE,
		"the caller's message should still be used",
	);
});

Deno.test("raiseToPanic() treats a message it can't read as absent", () => {
	// Given: an issue, and options whose message getter throws
	const subject = noRegion();
	const options = {
		get message(): string {
			throw new TypeError("no message here");
		},
	};

	// When: it is raised with those options
	const thrown = assertThrows(
		() => raiseToPanic(subject, options),
		Panic,
		undefined,
		"raiseToPanic should throw a Panic, not the getter's error",
	);

	// Then: the panic falls back to the issue's own message
	assertEquals(
		thrown.message,
		MESSAGE,
		"an unreadable message should fall back to the issue's",
	);
});

Deno.test("raiseToPanic() names a panic from an empty code just Panic", () => {
	// Given: an issue with an empty code
	const subject = issue({ value: 1, code: "", message: MESSAGE });

	// When: it is raised to a panic
	const thrown = assertThrows(
		() => raiseToPanic(subject),
		Panic,
		MESSAGE,
		"raiseToPanic should throw a Panic",
	);

	// Then: the name has no code in it
	assertEquals(thrown.name, "Panic", "an empty code should add no name");
});

Deno.test("toPanic() returns the panic raiseToPanic throws, without throwing", () => {
	// Given: an issue
	const subject = noRegion();

	// When: it is made a panic without throwing, and raised to one
	const made = toPanic(subject, { message: CALLER_MESSAGE });
	const thrown = assertThrows(
		() => raiseToPanic(subject, { message: CALLER_MESSAGE }),
		Panic,
		CALLER_MESSAGE,
		"raiseToPanic should throw a Panic",
	);

	// Then: both are Panics with the same name, message and cause
	assert(made instanceof Panic, "toPanic should return a Panic");

	assertEquals(
		[made.name, made.message],
		[thrown.name, thrown.message],
		"toPanic's panic should be named and worded as raiseToPanic's",
	);

	assertStrictEquals(
		made.cause,
		subject,
		"toPanic's panic should be caused by the issue itself",
	);
});

Deno.test("toPanic() never throws, given an issue or a message it can't read", () => {
	// Given: an issue whose struct can't be read, and options whose message
	// getter throws
	const subject = unreadableIssue();
	const options = {
		get message(): string {
			throw new TypeError("no message here");
		},
	};

	// When: it is made a panic with those options
	const made = toPanic(subject, options);

	// Then: the panic is unnamed, says the issue couldn't be read, and is
	// caused by the value it was given
	assertEquals(
		[made.name, made.message],
		["Panic", UNREADABLE_ISSUE_RAISED],
		"a panic from an unreadable issue should be unnamed and say so",
	);

	assertStrictEquals(
		made.cause,
		subject,
		"the panic's cause should still be the value it was given",
	);
});

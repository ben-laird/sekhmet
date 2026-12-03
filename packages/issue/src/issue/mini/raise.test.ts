/**
 * `raiseToPanic` throws a `Panic` named after the issue's code, worded with the
 * issue's message unless the caller gives one, and caused by the issue.
 */

import { Panic } from "@sekhmet/primordials/panic";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { type Issue, issue } from "./core.ts";
import { raiseToPanic } from "./raise.ts";

/** The code of the issue a panic here is caused by. */
const CODE = "limits/NoRegion";

/** The issue's own message. */
const MESSAGE = "No rate limit for `eu-west`.";

/** A message of the caller's own, as enum's `expect` passes one. */
const CALLER_MESSAGE = "every region should have a rate limit";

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

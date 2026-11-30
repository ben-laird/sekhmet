/** Reading a mini `Poll` as an `Option` with `ready`. */

import { None, Some } from "@sekhmet/enum/option/mini";
import { Pending, Ready, ready } from "@sekhmet/enum/poll/mini";
import { assertEquals } from "@std/assert";

Deno.test("ready is Some of a Ready poll's value and None for Pending", () => {
	// Given: a ready poll and a pending one
	/** The value the ready poll holds. */
	const VALUE = 42;

	const done = Ready(VALUE);
	const waiting = Pending<number>();

	// When: each is read as an Option
	const read = [ready(done), ready(waiting)];

	// Then: only the ready poll's read is Some
	assertEquals(
		read,
		[Some(VALUE), None()],
		"ready should be Some of the value for Ready and None for Pending",
	);
});

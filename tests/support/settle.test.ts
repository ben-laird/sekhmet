/**
 * `settle` runs every pending fake timer, with the microtasks between them,
 * so a chain of timers and promises finishes without a real wait.
 *
 * @module
 */

import { assertEquals } from "@std/assert";
import { FakeTime } from "@std/testing/time";
import { settle } from "./settle.ts";

Deno.test("settle runs a chain of timers and promises to its end, leaving the clock at the last timer", async () => {
	// Given: fake time, and a timer whose callback resolves a promise whose
	// reaction arms a second timer
	/** When the first timer is due, in milliseconds. */
	const FIRST_MS = 100;

	/** How long after the promise the second timer is due, in milliseconds. */
	const SECOND_MS = 50;

	using time = new FakeTime();
	const start = Date.now();
	const steps: string[] = [];
	setTimeout(() => {
		steps.push("first timer");
		Promise.resolve().then(() => {
			steps.push("promise");
			setTimeout(() => steps.push("second timer"), SECOND_MS);
		});
	}, FIRST_MS);

	// When: the fake time settles
	await settle({ time });

	// Then: every step ran, in order, and the clock is at the second timer
	assertEquals(
		steps,
		["first timer", "promise", "second timer"],
		"settle should run each timer and the promise between them, in order",
	);

	assertEquals(
		Date.now() - start,
		FIRST_MS + SECOND_MS,
		"settle should leave the clock at the last timer's due time",
	);
});

Deno.test("settle returns at once when no timer is pending, leaving the clock where it was", async () => {
	// Given: fake time with no timer pending
	using time = new FakeTime();
	const start = Date.now();

	// When: the fake time settles
	await settle({ time });

	// Then: the clock didn't move
	assertEquals(
		Date.now(),
		start,
		"settling with no timer pending should not move the clock",
	);
});

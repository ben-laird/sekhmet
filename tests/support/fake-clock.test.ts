import { Panic } from "@sekhmet/panic";
import { assertEquals, assertThrows } from "@std/assert";
import { fakeClock } from "./fake-clock.ts";

Deno.test("a fake clock starts at 0 ms and moves only when advanced", () => {
	// Given: a fake clock, and two steps
	/** The first step forward, in milliseconds. */
	const FIRST_STEP_MS = 250;

	/** The second step forward, in milliseconds. */
	const SECOND_STEP_MS = 500;

	const { clock, advance } = fakeClock();

	// When: it is read, then advanced twice
	const start = clock();
	const unmoved = clock();
	advance(FIRST_STEP_MS);
	const afterFirst = clock();
	advance(SECOND_STEP_MS);

	// Then: it read 0 until advanced, then the sum of the steps
	assertEquals(start, 0, "a new fake clock should read 0 ms");

	assertEquals(unmoved, 0, "reading the clock should not move it");

	assertEquals(
		afterFirst,
		FIRST_STEP_MS,
		"the clock should read the first step after advancing by it",
	);

	assertEquals(
		clock(),
		FIRST_STEP_MS + SECOND_STEP_MS,
		"the clock should read the sum of its steps",
	);
});

Deno.test("a fake clock panics when moved backward, and keeps its time", () => {
	// Given: a fake clock advanced once, and a step backward
	/** How far the clock has moved, in milliseconds. */
	const ELAPSED_MS = 100;

	/** A step backward, in milliseconds. */
	const BACKWARD_MS = -1;

	const { clock, advance } = fakeClock();
	advance(ELAPSED_MS);

	// When / Then: advancing backward panics
	assertThrows(
		() => advance(BACKWARD_MS),
		Panic,
		undefined,
		"advancing a fake clock backward should panic",
	);

	// Then: the clock still reads its time
	assertEquals(
		clock(),
		ELAPSED_MS,
		"a rejected step should leave the clock's time unchanged",
	);
});

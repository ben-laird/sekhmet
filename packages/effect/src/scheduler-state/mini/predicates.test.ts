/**
 * How the `SchedulerState` predicates tell its kinds apart: each holds for its
 * own kind only.
 */

import { assertEquals } from "@std/assert";
import { Idle, Running, Scheduled, type SchedulerState } from "./core.ts";
import { isIdle, isRunning, isScheduled } from "./predicates.ts";

Deno.test("each predicate holds for its own kind only", () => {
	// Given: one scheduler state of each kind
	const values: SchedulerState[] = [Idle(), Scheduled(), Running()];

	// When: every predicate tests every value
	const table = values.map((value) => {
		return [isIdle(value), isScheduled(value), isRunning(value)];
	});

	// Then: each predicate holds for its own kind only
	assertEquals(
		table,
		[
			[true, false, false],
			[false, true, false],
			[false, false, true],
		],
		"each predicate should hold for its own kind only",
	);
});

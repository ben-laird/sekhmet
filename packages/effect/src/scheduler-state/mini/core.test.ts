/**
 * How the `SchedulerState` constructors build each kind of scheduler state: one constructor
 * per variant, each holding its payload.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { Idle, Running, Scheduled, SchedulerState } from "./core.ts";

Deno.test("each constructor builds its variant of SchedulerState", () => {
	// Given: one scheduler state of each kind
	const values: SchedulerState[] = [Idle(), Scheduled(), Running()];

	// When: each is read as an enum
	const read = values.map((value) => {
		return [unionKinds(value), union(value)];
	});

	// Then: each is a SchedulerState and an Enum, with its kind and payload
	for (const value of values) {
		assertInstanceOf(
			value,
			SchedulerState,
			"each constructor should build a SchedulerState",
		);

		assertInstanceOf(value, Enum, "a SchedulerState should be an Enum");
	}

	assertEquals(
		read,
		[
			["Idle", undefined],
			["Scheduled", undefined],
			["Running", undefined],
		],
		"each constructor should build its own kind, holding its payload",
	);
});

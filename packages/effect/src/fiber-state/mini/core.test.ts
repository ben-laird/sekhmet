/**
 * How the `FiberState` constructors build each kind of fiber state: one constructor
 * per variant, each holding its payload.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { Ready } from "@/src/continuation/mini/core.ts";
import { Success } from "@/src/effect/mini/effect.ts";
import type { FiberResult } from "@/src/fiber-error/mini/core.ts";
import {
	Complete,
	FiberState,
	Queued,
	type QueuedFiberState,
	Running,
	type RunningFiberState,
	Suspended,
	type SuspendedFiberState,
} from "./core.ts";

Deno.test("each constructor builds its variant of FiberState", () => {
	/** A queued fiber's record: the effect it will run, and no joiners. */
	const QUEUED_STATE: QueuedFiberState<void, number, string> = {
		effect: Success(1),
		finalizers: [],
	};

	/** A running fiber's record: its current step, and no joiners. */
	const RUNNING_STATE: RunningFiberState<number, string> = {
		currentOutput: Ready(Ok(1)),
		finalizers: [],
	};

	/** A suspended fiber's record: no cleanup, and no joiners. */
	const SUSPENDED_STATE: SuspendedFiberState<number, string> = {
		cancellation: undefined,
		finalizers: [],
	};

	/** A completed fiber's result. */
	const RESULT: FiberResult<number, string> = Ok(1);

	// Given: one fiber state of each kind
	const values: FiberState<void, number, string>[] = [
		Queued(QUEUED_STATE),
		Running(RUNNING_STATE),
		Suspended(SUSPENDED_STATE),
		Complete(RESULT),
	];

	// When: each is read as an enum
	const read = values.map((value) => {
		return [unionKinds(value), union(value)];
	});

	// Then: each is a FiberState and an Enum, with its kind and payload
	for (const value of values) {
		assertInstanceOf(
			value,
			FiberState,
			"each constructor should build a FiberState",
		);

		assertInstanceOf(value, Enum, "a FiberState should be an Enum");
	}

	assertEquals(
		read,
		[
			["Queued", QUEUED_STATE],
			["Running", RUNNING_STATE],
			["Suspended", SUSPENDED_STATE],
			["Complete", RESULT],
		],
		"each constructor should build its own kind, holding its payload",
	);
});

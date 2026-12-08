/**
 * How the `BreakerEvent` constructors build what a breaker's machine is
 * sent: one variant per event, each an `Enum`, and each typed as the
 * narrowed machine event a state that accepts only its kind takes.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import type { EventOf } from "@sekhmet/machine";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import type { BreakerSpec } from "@/src/spec.ts";
import {
	type Admission,
	BreakerEvent,
	Failure,
	Probe,
	Release,
	Success,
	Trial,
} from "./core.ts";

/** A trial's admission, at generation 5, that the result events carry. */
const admitted: Admission = { through: "trial", generation: 5 };

Deno.test("each constructor builds its variant of BreakerEvent", () => {
	// Given: one event of each kind
	const events: BreakerEvent[] = [
		Success(admitted),
		Failure(admitted),
		Probe(),
		Trial(),
		Release(admitted),
	];

	// When: each is read as an enum

	// Then: each is a BreakerEvent, with its kind and what it holds
	for (const event of events) {
		assertInstanceOf(
			event,
			BreakerEvent,
			"each constructor should build a BreakerEvent",
		);
	}

	assertInstanceOf(Probe(), Enum, "an event should be an Enum");

	assertEquals(
		events.map((event) => unionKinds(event)),
		["Success", "Failure", "Probe", "Trial", "Release"],
		"each constructor should build its own kind",
	);

	assertEquals(
		union(Success(admitted)),
		admitted,
		"a success should hold its admission",
	);

	assertEquals(
		union(Failure(admitted)),
		admitted,
		"a failure should hold its admission",
	);

	assertEquals(
		union(Release(admitted)),
		admitted,
		"a release should hold its admission",
	);
});

Deno.test("an event's constructor fits a state that accepts only its kind", () => {
	// Given: the events an open and a half-open breaker accept

	// When: each constructor's result is typed as its narrowed machine event
	const probed: EventOf<BreakerSpec, "Probe"> = Probe();
	const tried: EventOf<BreakerSpec, "Trial"> = Trial();
	const succeeded: EventOf<BreakerSpec, "Success"> = Success(admitted);
	const released: EventOf<BreakerSpec, "Release"> = Release(admitted);
	const misuse = (): void => {
		// @ts-expect-error: a trial is not a probe
		const _wrong: EventOf<BreakerSpec, "Probe"> = Trial();
	};

	// Then: they type-check, and hold their kinds at run time
	assertEquals(
		[
			unionKinds(probed),
			unionKinds(tried),
			unionKinds(succeeded),
			unionKinds(released),
		],
		["Probe", "Trial", "Success", "Release"],
		"each narrowed event should keep its kind at run time",
	);

	assert(
		typeof misuse === "function",
		"the rejected assignment should only be type-checked, never run",
	);
});

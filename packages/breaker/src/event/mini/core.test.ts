import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import type { EventOf } from "@sekhmet/machine";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import type { BreakerSpec } from "@/src/spec.ts";
import {
	type Admission,
	BreakerEvent,
	failure,
	probe,
	release,
	success,
	trial,
} from "./core.ts";

const admitted: Admission = { through: "trial", generation: 5 };

Deno.test("each constructor builds its variant of BreakerEvent", () => {
	// Given: one event of each kind
	const events: BreakerEvent[] = [
		success(admitted),
		failure(admitted),
		probe(),
		trial(),
		release(admitted),
	];

	// When: each is read as an enum

	// Then: each is a BreakerEvent, with its kind and what it holds
	for (const event of events) assertInstanceOf(event, BreakerEvent);

	assertInstanceOf(probe(), Enum);

	assertEquals(
		events.map((event) => unionKinds(event)),
		["success", "failure", "probe", "trial", "release"],
	);

	assertEquals(union(success(admitted)), admitted);

	assertEquals(union(failure(admitted)), admitted);

	assertEquals(union(release(admitted)), admitted);
});

Deno.test("an event's constructor fits a state that accepts only its kind", () => {
	// Given: the events an open and a half-open breaker accept

	// When: each constructor's result is typed as its narrowed machine event
	const probed: EventOf<BreakerSpec, "probe"> = probe();
	const tried: EventOf<BreakerSpec, "trial"> = trial();
	const succeeded: EventOf<BreakerSpec, "success"> = success(admitted);
	const released: EventOf<BreakerSpec, "release"> = release(admitted);
	const misuse = (): void => {
		// @ts-expect-error: a trial is not a probe
		const _wrong: EventOf<BreakerSpec, "probe"> = trial();
	};

	// Then: they type-check, and hold their kinds at run time
	assertEquals(
		[
			unionKinds(probed),
			unionKinds(tried),
			unionKinds(succeeded),
			unionKinds(released),
		],
		["probe", "trial", "success", "release"],
	);

	assert(typeof misuse === "function");
});

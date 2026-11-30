/**
 * The main `BreakerEvent`: a mini event with its predicates, accessor and
 * unwraps as methods, and `fromMini` to view a mini one as main.
 */

import * as enumMini from "@sekhmet/enum/core/mini";
import type { EventOf } from "@sekhmet/machine";
import { assert, assertInstanceOf, assertStrictEquals } from "@std/assert";
import type { BreakerSpec } from "@/src/spec.ts";
import * as mini from "../mini/mod.ts";
import { BreakerEvent, probe, success } from "./mod.ts";

Deno.test("main BreakerEvent is a mini one, and fromMini views a mini one", () => {
	// Given: a mini event, its main view, and a main event
	const miniEvent = mini.probe();
	const view = BreakerEvent.fromMini(miniEvent);
	const main = probe();

	// When: each is checked against both classes

	// Then: both are main and mini, and a main event views as itself
	assertInstanceOf(
		view,
		BreakerEvent,
		"fromMini should view a mini event as a main one",
	);

	assertInstanceOf(
		main,
		mini.BreakerEvent,
		"a main event should also be a mini one",
	);

	assertStrictEquals(
		BreakerEvent.fromMini(main),
		main,
		"fromMini should return a main event unchanged",
	);
});

Deno.test("main constructors keep their variant and gain methods", () => {
	/** The generation the trial was admitted at. */
	const GENERATION = 5;

	// Given: a main success, typed as the machine event it is
	const event: EventOf<BreakerSpec, "success"> & BreakerEvent = success({
		through: "trial",
		generation: GENERATION,
	});

	// When: it is tested with its methods

	// Then: they hold, and its admission reads directly
	assert(
		event.isSuccessAnd(({ through }) => through === "trial"),
		"isSuccessAnd should hold for a trial's success",
	);

	assert(!event.isProbe(), "a success should not be a probe");

	assertStrictEquals(
		enumMini.union(event).generation,
		GENERATION,
		"the success should read its admission's generation directly",
	);
});

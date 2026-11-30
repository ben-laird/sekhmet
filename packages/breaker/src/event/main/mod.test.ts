/** The main BreakerEvent. */

import { union } from "@sekhmet/enum/core/mini";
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
	assertInstanceOf(view, BreakerEvent);

	assertInstanceOf(main, mini.BreakerEvent);

	assertStrictEquals(BreakerEvent.fromMini(main), main);
});

Deno.test("main constructors keep their variant and gain methods", () => {
	// Given: a main success, typed as the machine event it is
	const event: EventOf<BreakerSpec, "success"> & BreakerEvent = success({
		through: "trial",
		generation: 5,
	});

	// When: it is tested with its methods

	// Then: they hold, and its admission reads directly
	assert(event.isSuccessAnd(({ through }) => through === "trial"));

	assert(!event.isProbe());

	assertStrictEquals(union(event).generation, 5);
});

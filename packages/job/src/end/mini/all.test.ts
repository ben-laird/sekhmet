import { assertEquals } from "@std/assert";
import { all } from "./all.ts";
import { Blocked, Cancelled, Failed, Skipped, Succeeded } from "./core.ts";

Deno.test("all: every success gives the values, keyed the same", () => {
	// Given: two successes
	/** The version job's value. */
	const VERSION = "1.2.0";

	/** The build job's output directory. */
	const OUT_DIR = "dist";

	const outcomes = {
		version: Succeeded(VERSION),
		build: Succeeded({ outDir: OUT_DIR }),
	};

	// When: they're combined
	const combined = all(outcomes);

	// Then: one success holding both
	assertEquals(
		combined,
		Succeeded({ version: VERSION, build: { outDir: OUT_DIR } }),
		"all successes should combine into one success keyed like its input",
	);
});

Deno.test("all: an empty record succeeds, as Promise.all([]) does", () => {
	// Given: no outcomes

	// When: they're combined

	// Then: an empty success
	assertEquals(
		all({}),
		Succeeded({}),
		"combining no outcomes should succeed with an empty record",
	);
});

Deno.test("all: unhealthy beats cancelled beats skipped", () => {
	// Given: a mix of every non-success
	/** The key of the failed job, which the blocked one waited on. */
	const LINT = "lint";

	const outcomes = {
		[LINT]: Failed(new Error(LINT)),
		skipped: Skipped(),
		cancelled: Cancelled(),
		test: Blocked([LINT]),
	};

	// When: they're combined

	// Then: Blocked, naming the unhealthy keys in order
	assertEquals(
		all(outcomes),
		Blocked([LINT, "test"]),
		"any unhealthy outcome should block the whole, naming each unhealthy key in order",
	);

	// Then: without the unhealthy ones, cancelled wins; without it, skipped
	assertEquals(
		all({ s: Skipped(), c: Cancelled() }),
		Cancelled(),
		"with no unhealthy outcome, a cancellation should outrank a skip",
	);

	assertEquals(
		all({ ok: Succeeded(1), s: Skipped() }),
		Skipped(),
		"with only successes and skips, the whole should be skipped",
	);
});

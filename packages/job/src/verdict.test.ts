import { assertEquals } from "@std/assert";
import {
	Blocked,
	Cancelled,
	Failed,
	Skipped,
	Succeeded,
} from "@/src/end/main/mod.ts";
import { passed } from "@/src/verdict.ts";

Deno.test("passed: every job is passing, or failed with continueOnError", () => {
	// Given: outcomes of each kind
	const ok = { outcome: Succeeded(1), continueOnError: false };
	const skipped = { outcome: Skipped(), continueOnError: false };
	const optional = { outcome: Failed("flaky"), continueOnError: true };
	const failed = { outcome: Failed("boom"), continueOnError: false };
	const blocked = { outcome: Blocked(["x"]), continueOnError: true };
	const cancelled = { outcome: Cancelled(), continueOnError: true };

	// When: each set is judged

	// Then: only passing outcomes and optional failures keep it passing
	assertEquals(passed([]), true, "a run of no jobs should pass");

	assertEquals(
		passed([ok, skipped, optional]),
		true,
		"successes, skips and a failure with continueOnError should pass",
	);

	assertEquals(
		passed([ok, failed]),
		false,
		"a failure without continueOnError should fail the run",
	);

	assertEquals(
		passed([blocked]),
		false,
		"a blocked job should fail the run, even with continueOnError",
	);

	assertEquals(
		passed([cancelled]),
		false,
		"a cancelled job should fail the run, even with continueOnError",
	);
});

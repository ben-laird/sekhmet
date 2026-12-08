import { assertEquals } from "@std/assert";
import { always, cancelled, failure, success } from "@/src/condition.ts";
import {
	Blocked,
	Cancelled,
	Failed,
	Skipped,
	Succeeded,
} from "@/src/end/main/mod.ts";

const FINE = { build: Succeeded("dist") };
const BROKEN = { build: Failed(new Error("boom")), test: Blocked(["build"]) };

Deno.test("success() holds when all needs succeeded and the run goes on", () => {
	// Given: successful, skipped and cancelled needs

	// When: success() is tested

	// Then: only all-succeeded needs in a live run pass
	assertEquals(
		success().test({ cancelled: false, outcomes: FINE }),
		true,
		"success() should hold when every need succeeded in a live run",
	);

	assertEquals(
		success().test({ cancelled: false, outcomes: {} }),
		true,
		"success() should hold with no needs in a live run",
	);

	assertEquals(
		success().test({ cancelled: true, outcomes: FINE }),
		false,
		"success() should not hold once the run is cancelled",
	);

	assertEquals(
		success().test({ cancelled: false, outcomes: { s: Skipped() } }),
		false,
		"success() should not hold when a need was skipped",
	);
});

Deno.test("failure() holds when some need is unhealthy", () => {
	// Given: unhealthy, cancelled and fine needs

	// When: failure() is tested

	// Then: only an unhealthy need passes; a cancel alone doesn't
	assertEquals(
		failure().test({ cancelled: false, outcomes: BROKEN }),
		true,
		"failure() should hold when a need is unhealthy",
	);

	assertEquals(
		failure().test({ cancelled: true, outcomes: FINE }),
		false,
		"failure() should not hold when every need succeeded, even if cancelled",
	);

	assertEquals(
		failure().test({ cancelled: true, outcomes: { c: Cancelled() } }),
		false,
		"failure() should not hold for a cancelled need alone",
	);
});

Deno.test("cancelled() and always() read only the cancel flag", () => {
	// Given: a live run and a cancelled one

	// When: each condition is tested

	// Then: cancelled() follows the flag; always() always holds
	assertEquals(
		cancelled().test({ cancelled: true, outcomes: FINE }),
		true,
		"cancelled() should hold in a cancelled run, however its needs ended",
	);

	assertEquals(
		cancelled().test({ cancelled: false, outcomes: BROKEN }),
		false,
		"cancelled() should not hold in a live run, however its needs ended",
	);

	assertEquals(
		always().test({ cancelled: true, outcomes: BROKEN }),
		true,
		"always() should hold even in a cancelled run with broken needs",
	);
});

Deno.test("each condition describes itself for a dry run", () => {
	// Given: every built-in

	// When: their descriptions are read

	// Then: each names itself, and only success() is of kind success
	assertEquals(
		[success(), failure(), cancelled(), always()].map((c) => [
			c.describe,
			c.kind,
		]),
		[
			["success()", "success"],
			["failure()", "any"],
			["cancelled()", "any"],
			["always()", "any"],
		],
		"each built-in should name itself, and only success() be of kind success",
	);
});

import { assertEquals } from "@std/assert";
import { always, canceled, failure, success } from "@/src/condition.ts";
import {
	Blocked,
	Canceled,
	Failed,
	Skipped,
	Succeeded,
} from "@/src/end/main/mod.ts";

const FINE = { build: Succeeded("dist") };
const BROKEN = { build: Failed(new Error("boom")), test: Blocked(["build"]) };

Deno.test("success() holds when all needs succeeded and the run goes on", () => {
	// Given: successful, skipped and canceled needs

	// When: success() is tested

	// Then: only all-succeeded needs in a live run pass
	assertEquals(
		success().test({ canceled: false, outcomes: FINE }),
		true,
		"success() should hold when every need succeeded in a live run",
	);

	assertEquals(
		success().test({ canceled: false, outcomes: {} }),
		true,
		"success() should hold with no needs in a live run",
	);

	assertEquals(
		success().test({ canceled: true, outcomes: FINE }),
		false,
		"success() should not hold once the run is canceled",
	);

	assertEquals(
		success().test({ canceled: false, outcomes: { s: Skipped() } }),
		false,
		"success() should not hold when a need was skipped",
	);
});

Deno.test("failure() holds when some need is unhealthy", () => {
	// Given: unhealthy, canceled and fine needs

	// When: failure() is tested

	// Then: only an unhealthy need passes; a cancel alone doesn't
	assertEquals(
		failure().test({ canceled: false, outcomes: BROKEN }),
		true,
		"failure() should hold when a need is unhealthy",
	);

	assertEquals(
		failure().test({ canceled: true, outcomes: FINE }),
		false,
		"failure() should not hold when every need succeeded, even if canceled",
	);

	assertEquals(
		failure().test({ canceled: true, outcomes: { c: Canceled() } }),
		false,
		"failure() should not hold for a canceled need alone",
	);
});

Deno.test("canceled() and always() read only the cancel flag", () => {
	// Given: a live run and a canceled one

	// When: each condition is tested

	// Then: canceled() follows the flag; always() always holds
	assertEquals(
		canceled().test({ canceled: true, outcomes: FINE }),
		true,
		"canceled() should hold in a canceled run, however its needs ended",
	);

	assertEquals(
		canceled().test({ canceled: false, outcomes: BROKEN }),
		false,
		"canceled() should not hold in a live run, however its needs ended",
	);

	assertEquals(
		always().test({ canceled: true, outcomes: BROKEN }),
		true,
		"always() should hold even in a canceled run with broken needs",
	);
});

Deno.test("each condition describes itself for a dry run", () => {
	// Given: every built-in

	// When: their descriptions are read

	// Then: each names itself, and only success() is of kind success
	assertEquals(
		[success(), failure(), canceled(), always()].map((c) => [
			c.describe,
			c.kind,
		]),
		[
			["success()", "success"],
			["failure()", "any"],
			["canceled()", "any"],
			["always()", "any"],
		],
		"each built-in should name itself, and only success() be of kind success",
	);
});

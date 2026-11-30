import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { blockedBy, error, value } from "./accessors.ts";
import { Blocked, Cancelled, Failed, Skipped, Succeeded } from "./core.ts";

Deno.test("each accessor reads its own variant's payload", () => {
	// Given: one outcome for each payload
	/** What the succeeding job returned. */
	const OUT_DIR = "dist";

	/** The job a blocked job waited on. */
	const BLOCKER = "lint";

	const failure = new Error("boom");

	// When: each is read through its accessor

	// Then: the payload comes back as Some
	assertEquals(
		unwrap(value(Succeeded(OUT_DIR))),
		OUT_DIR,
		"value should read a success's value",
	);

	assertEquals(
		unwrap(error(Failed(failure))),
		failure,
		"error should read a failure's error",
	);

	assertEquals(
		unwrap(blockedBy(Blocked([BLOCKER]))),
		[BLOCKER],
		"blockedBy should read the keys a blocked job waited on",
	);
});

Deno.test("an accessor is None for every other variant", () => {
	// Given: outcomes without the payload asked for

	// When: each is read through another variant's accessor

	// Then: the result is None
	assertEquals(
		isNone(value(Skipped())),
		true,
		"a skipped job should have no value",
	);

	assertEquals(
		isNone(error(Cancelled())),
		true,
		"a cancelled job should have no error",
	);

	assertEquals(
		isNone(blockedBy(Succeeded(1))),
		true,
		"a succeeded job should have no blockers",
	);
});

/**
 * The release workflow's read-only check: what `release=…` line it answers
 * for each `dv status` answer, and that a failing dv fails it.
 */

import {
	Err,
	isErr,
	Ok,
	type Result,
	unwrap,
	unwrapErr,
} from "@sekhmet/enum/result/mini";
import { assert, assertEquals } from "@std/assert";
import { check, type DvStatus } from "./check.ts";

/**
 * A fake `dv status --json` that answers with a plan.
 *
 * @param args.pending Packages with pending Records.
 * @param args.untagged Packages whose current version has no tag.
 * @returns A `DvStatus` that succeeds with that plan.
 */
function dvAnswering({
	pending,
	untagged,
}: {
	pending: readonly string[];
	untagged: readonly string[];
}): DvStatus {
	const plan = {
		schema: "urn:dv:schema:v1:plan",
		pending: pending.map((name) => ({ package: name })),
		awaitingRelease: untagged.map((name) => ({
			package: name,
			version: "0.1.0",
			tag: `${name}@0.1.0`,
			releaseNotes: "",
		})),
	};
	return (): Promise<Result<string, string>> => {
		return Promise.resolve(Ok(JSON.stringify(plan)));
	};
}

/** A package the fakes report on. */
const PACKAGE = "@sekhmet/vow";

/** The error the failing fake reports, as `succeed` words a non-zero exit. */
const DV_FAILURE = "dv status --json exited with 1";

Deno.test("check releases when Records are pending", async () => {
	// Given: dv reports a pending Record
	const dvStatus = dvAnswering({ pending: [PACKAGE], untagged: [] });

	// When: checking without force
	const line = await check({ force: false, dvStatus });

	// Then: the run goes on to release
	assertEquals(
		unwrap(line),
		"release=true",
		"a pending Record should answer release=true",
	);
});

Deno.test("check ends the run when nothing is pending", async () => {
	// Given: dv reports no Records and nothing untagged
	const dvStatus = dvAnswering({ pending: [], untagged: [] });

	// When: checking without force
	const line = await check({ force: false, dvStatus });

	// Then: the run ends before the gate
	assertEquals(
		unwrap(line),
		"release=false",
		"a quiet main should answer release=false",
	);
});

Deno.test("check releases a quiet main when forced", async () => {
	// Given: dv reports no Records and nothing untagged
	const dvStatus = dvAnswering({ pending: [], untagged: [] });

	// When: checking a forced recovery run
	const line = await check({ force: true, dvStatus });

	// Then: the run goes on, to retry already-tagged versions
	assertEquals(
		unwrap(line),
		"release=true",
		"a forced run should answer release=true",
	);
});

Deno.test("check fails when dv fails", async () => {
	// Given: dv status exits with an error
	const dvStatus: DvStatus = () => Promise.resolve(Err(DV_FAILURE));

	// When: checking without force
	const line = await check({ force: false, dvStatus });

	// Then: the check fails with dv's error instead of answering either way
	assert(isErr(line), "a dv failure should fail the check");

	assertEquals(
		unwrapErr(line),
		DV_FAILURE,
		"the check should report dv's failure",
	);
});

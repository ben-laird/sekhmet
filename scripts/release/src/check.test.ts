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
	return dvPrinting(JSON.stringify(plan));
}

/** A package the fakes report on. */
const PACKAGE = "@sekhmet/vow";

/** The error the failing fake reports, as `succeed` words a non-zero exit. */
const DV_FAILURE = "dv status --json exited with 1";

/** How the check words an answer it can't read as dv's plan. */
const UNREADABLE = "unexpected dv status output";

/**
 * A fake `dv status --json` that succeeds with the given stdout.
 *
 * @param stdout What dv prints.
 * @returns A `DvStatus` that answers with it.
 */
function dvPrinting(stdout: string): DvStatus {
	return (): Promise<Result<string, string>> => {
		return Promise.resolve(Ok(stdout));
	};
}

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

Deno.test("check fails on an answer that isn't dv's plan", async (t) => {
	await t.step("not JSON", async () => {
		// Given: dv succeeds but prints something that isn't JSON
		const dvStatus = dvPrinting("not json");

		// When: checking without force
		const line = await check({ force: false, dvStatus });

		// Then: the check fails, saying dv's output was unexpected
		assert(isErr(line), "an unreadable answer should fail the check");

		assert(
			unwrapErr(line).startsWith(UNREADABLE),
			"the check should say dv's output was unexpected",
		);
	});

	await t.step("another schema", async () => {
		// Given: dv prints JSON under a contract the driver doesn't know
		const dvStatus = dvPrinting(
			JSON.stringify({ schema: "urn:dv:schema:v2:plan", pending: [] }),
		);

		// When: checking without force
		const line = await check({ force: false, dvStatus });

		// Then: the check fails, saying dv's output was unexpected
		assert(isErr(line), "another schema should fail the check");

		assert(
			unwrapErr(line).startsWith(UNREADABLE),
			"the check should say dv's output was unexpected",
		);
	});
});

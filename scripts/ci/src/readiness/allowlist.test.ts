import { assertEquals } from "@std/assert";
import {
	type AllowlistEntry,
	type Triage,
	triage,
	UPDATE_RATCHET,
} from "./allowlist.ts";
import type { CheckId, Finding } from "./finding.ts";

const README: Finding = {
	check: "package-files",
	file: "packages/a/README.md",
	message: "published package @sekhmet/a has no README.md",
};
const DOC: Finding = {
	check: "doc-lint",
	file: "packages/a/mod.ts",
	line: 4,
	message: "private-type-ref: public type 'A' references private type 'B'",
};
const STATIC = new Set<CheckId>(["package-files"]);
const PATH = "allowlisted.ts";

Deno.test("triage allowlists a finding its entry matches and fails the rest", () => {
	// Given: a README finding with a file-wide entry, and an unlisted finding
	const allowlist: AllowlistEntry[] = [
		{ check: "package-files", file: README.file, until: "#8" },
	];
	const other = { ...README, file: "packages/b/README.md" };

	// When: triaging both
	const result = triage({
		findings: [README, other],
		allowlist,
		checks: STATIC,
		allowlistPath: PATH,
	});

	// Then: the listed one is a warning until #8, the other an error
	assertEquals(result.allowlisted, [{ finding: README, until: "#8" }]);

	assertEquals(result.errors, [other]);
});

Deno.test("triage matches an entry with a message only on that exact message", () => {
	// Given: an entry for one doc-lint message at a file
	const allowlist: AllowlistEntry[] = [
		{ check: "doc-lint", file: DOC.file, message: DOC.message, until: "#5" },
	];
	const newError = { ...DOC, message: "private-type-ref: something new" };

	// When: a new message appears at the same file
	const result = triage({
		findings: [DOC, newError],
		allowlist,
		checks: new Set(["doc-lint"]),
		allowlistPath: PATH,
	});

	// Then: only the listed message is held back; the new one fails
	assertEquals(result.allowlisted.length, 1);

	assertEquals(result.errors, [newError]);
});

Deno.test("triage fails on a stale entry for a check it ran, and ignores other checks' entries", () => {
	// Given: entries for a fixed README and for doc-lint, in a static run
	const allowlist: AllowlistEntry[] = [
		{ check: "package-files", file: README.file, until: "#8" },
		{ check: "doc-lint", file: DOC.file, until: "#5" },
	];

	// When: triaging a run that found nothing
	const result = triage({
		findings: [],
		allowlist,
		checks: STATIC,
		allowlistPath: PATH,
	});

	// Then: the README entry is reported stale; the doc-lint one is not judged
	assertEquals(result.errors, [
		{
			check: "allowlist",
			file: PATH,
			message:
				"stale entry: no package-files finding at packages/a/README.md; remove it (it was waiting on #8)",
		},
	]);
});

/** The file every ratchet test counts findings at. */
const TEST_FILE = "packages/a/a.test.ts";

/** The count every ratchet test records for {@linkcode TEST_FILE}. */
const RECORDED = 2;

/** A ratchet holding {@linkcode RECORDED} findings at {@linkcode TEST_FILE}. */
const RATCHET: AllowlistEntry = {
	check: "given-when-then",
	file: TEST_FILE,
	until: "#150",
	count: RECORDED,
};

function triageCount(count: number): Triage {
	const findings = Array.from({ length: count }, (_, index): Finding => {
		return {
			check: "given-when-then",
			file: TEST_FILE,
			line: index + 1,
			message: "Deno.test is missing // Then: comments",
		};
	});
	return triage({
		findings,
		allowlist: [RATCHET],
		checks: new Set(["given-when-then"]),
		allowlistPath: PATH,
	});
}

Deno.test("triage holds back exactly a ratchet's count as one warning", () => {
	// Given: as many findings at the file as its ratchet records

	// When: triaging them
	const result = triageCount(RECORDED);

	// Then: they are one warning for the file, and nothing fails
	assertEquals(result.errors, [], "a ratchet at its count should not fail");

	assertEquals(
		result.allowlisted,
		[
			{
				finding: {
					check: "given-when-then",
					file: TEST_FILE,
					message: "2 held back by its ratchet",
				},
				until: "#150",
			},
		],
		"the file's findings should be one warning",
	);
});

Deno.test("triage fails a file with more findings than its ratchet allows", () => {
	// Given: one finding more than the ratchet records

	// When: triaging them
	const result = triageCount(RECORDED + 1);

	// Then: the file fails with one error, and nothing is held back
	assertEquals(
		result.errors,
		[
			{
				check: "given-when-then",
				file: TEST_FILE,
				message:
					"3 findings, 1 more than the 2 its ratchet allows; fix the new ones (`readiness.ts static --no-allowlist` lists them all)",
			},
		],
		"a new finding should fail the file",
	);

	assertEquals(result.allowlisted, [], "nothing should be held back");
});

Deno.test("triage makes a ratchet stale when its file has fewer findings, so it only tightens", () => {
	// Given: one finding fewer than recorded, and then none

	// When: triaging each
	const fewer = triageCount(RECORDED - 1);
	const none = triageCount(0);

	// Then: each fails at the allowlist, asking to lower or remove the record
	assertEquals(
		fewer.errors,
		[
			{
				check: "allowlist",
				file: PATH,
				message: `stale ratchet: 1 given-when-then findings at ${TEST_FILE}, below its record of 2; lower it to 1 (run \`${UPDATE_RATCHET}\`)`,
			},
		],
		"a lower count should ask for the record to come down",
	);

	assertEquals(
		none.errors.map(({ message }) => message),
		[
			`stale ratchet: 0 given-when-then findings at ${TEST_FILE}, below its record of 2; remove it (run \`${UPDATE_RATCHET}\`)`,
		],
		"a file with no findings should ask for its record to go",
	);

	assertEquals(
		[...fewer.allowlisted, ...none.allowlisted],
		[],
		"a stale ratchet should hold nothing back",
	);
});

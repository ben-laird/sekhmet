import { assertEquals } from "@std/assert";
import type { Finding } from "./finding.ts";
import {
	counted,
	type RatchetRecord,
	ratchetRecords,
	renderRatchet,
	updateRatchet,
} from "./ratchet.ts";

/** A file the records count findings at. */
const FILE_A = "packages/a/a.test.ts";

/** Another file the records count findings at. */
const FILE_B = "packages/b/b.test.ts";

/** A Given/When/Then record of three findings at A and two at B. */
const RECORD: RatchetRecord = {
	check: "given-when-then",
	until: "#150",
	counts: { [FILE_A]: 3, [FILE_B]: 2 },
};

function findingsAt(file: string, count: number): Finding[] {
	return Array.from({ length: count }, (): Finding => {
		return { check: "given-when-then", file, message: "missing" };
	});
}

Deno.test("counted turns a record into one counted entry per file", () => {
	// Given: a record of two files

	// When: expanding it
	const entries = counted(RECORD);

	// Then: each file is a ratchet entry with its count
	assertEquals(
		entries,
		[
			{ check: "given-when-then", file: FILE_A, until: "#150", count: 3 },
			{ check: "given-when-then", file: FILE_B, until: "#150", count: 2 },
		],
		"each file should be one counted entry",
	);
});

Deno.test("updateRatchet lowers counts and drops a file at zero, but never raises one", () => {
	// Given: A dropped to one finding, B gone, and a new file C with findings
	const findings = [
		...findingsAt(FILE_A, 1),
		...findingsAt("packages/c/c.test.ts", 4),
	];

	// When: updating the record
	const records = updateRatchet({ recorded: [RECORD], findings });

	// Then: A is lowered, B removed, and C not added
	assertEquals(
		records,
		[{ ...RECORD, counts: { [FILE_A]: 1 } }],
		"the record should only tighten",
	);
});

Deno.test("updateRatchet keeps a count the run exceeds, so the gate still fails", () => {
	// Given: A gained a finding
	const findings = [...findingsAt(FILE_A, 4), ...findingsAt(FILE_B, 2)];

	// When: updating the record
	const records = updateRatchet({ recorded: [RECORD], findings });

	// Then: A keeps its recorded three
	assertEquals(records, [RECORD], "a count should never rise");
});

Deno.test("updateRatchet records a seeded check afresh and drops a record left empty", () => {
	// Given: findings of a new check at B, and none left for the old record
	const findings: Finding[] = [
		{ check: "todo", file: FILE_B, message: "a" },
		{ check: "todo", file: FILE_B, message: "b" },
		{ check: "todo", file: FILE_A, message: "c" },
	];

	// When: seeding the new check
	const records = updateRatchet({
		recorded: [RECORD],
		findings,
		seed: { check: "todo", until: "#7" },
	});

	// Then: only the seeded record is left, its files sorted
	assertEquals(
		records,
		[{ check: "todo", until: "#7", counts: { [FILE_A]: 1, [FILE_B]: 2 } }],
		"the seed should record every file as it is",
	);

	assertEquals(
		Object.keys(records[0]?.counts ?? {}),
		[FILE_A, FILE_B],
		"files should be sorted",
	);
});

Deno.test("ratchetRecords reads back what counted expands", () => {
	// Given: a record's entries, and an uncounted entry
	const entries = [
		...counted(RECORD),
		{ check: "todo" as const, file: FILE_A, until: "#7" as const },
	];

	// When: reading the records back
	const records = ratchetRecords(entries);

	// Then: the record comes back whole, and the uncounted entry is ignored
	assertEquals(records, [RECORD], "the round trip should be lossless");
});

Deno.test("renderRatchet writes a module of counted records, or an empty list", () => {
	// Given: one record, and none

	// When: rendering each
	const source = renderRatchet([RECORD]);
	const empty = renderRatchet([]);

	// Then: the record is a counted() call listing its files
	assertEquals(
		source.split("\n").slice(8),
		[
			'import type { AllowlistEntry } from "./allowlist.ts";',
			'import { counted } from "./ratchet.ts";',
			"",
			"/** Every ratchet, as allowlist entries. */",
			"export const RATCHETED: readonly AllowlistEntry[] = [",
			"\t...counted({",
			'\t\tcheck: "given-when-then",',
			'\t\tuntil: "#150",',
			"\t\tcounts: {",
			'\t\t\t"packages/a/a.test.ts": 3,',
			'\t\t\t"packages/b/b.test.ts": 2,',
			"\t\t},",
			"\t}),",
			"];",
			"",
		],
		"the record should render as counted()",
	);

	assertEquals(
		empty.split("\n").slice(-2),
		["export const RATCHETED: readonly AllowlistEntry[] = [];", ""],
		"no records should render an empty list",
	);
});

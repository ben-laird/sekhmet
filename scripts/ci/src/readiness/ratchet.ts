/**
 * Ratchets: allowlist entries with a count (see `allowlist.ts`), recorded
 * per check and file in `ratcheted.ts`. A check that lands with thousands
 * of known failures records how many each file has; new code is held to
 * the rule at once, and each file's record only ever comes down.
 *
 * @module
 */

import type { AllowlistEntry } from "./allowlist.ts";
import type { CheckId, Finding } from "./finding.ts";

/** One check's ratchets: its issue and each file's count. */
export interface RatchetRecord {
	/** The check the counts are of */
	check: CheckId;
	/** The issue that brings every count to zero */
	until: `#${number}`;
	/** Repo-relative file to the findings it may have */
	counts: Readonly<Record<string, number>>;
}

/**
 * The allowlist entries a check's record stands for, one per file.
 *
 * @param record - The check, its issue and its counts
 * @returns A counted entry per file
 */
export function counted(record: RatchetRecord): AllowlistEntry[] {
	const { check, until, counts } = record;
	return Object.entries(counts).map(([file, count]) => {
		return { check, file, until, count };
	});
}

/** A check to record from scratch: every file's findings, as they are. */
export interface Seed {
	/** The check to record */
	check: CheckId;
	/** The issue its records wait on */
	until: `#${number}`;
}

/**
 * The records after a run, which only tighten: each file's count drops to
 * what the run found when that is lower, and a file at zero leaves its
 * record. A run never raises a count or adds a file, except for a
 * {@linkcode Seed}'s check, which is recorded afresh from the findings.
 */
export function updateRatchet({
	recorded,
	findings,
	seed,
}: {
	recorded: readonly RatchetRecord[];
	findings: readonly Finding[];
	seed?: Seed;
}): RatchetRecord[] {
	const found = new Map<string, number>();
	const key = (check: CheckId, file: string): string => `${check}\0${file}`;
	for (const { check, file } of findings) {
		found.set(key(check, file), (found.get(key(check, file)) ?? 0) + 1);
	}

	const tightened = recorded
		.filter((record) => record.check !== seed?.check)
		.map((record): RatchetRecord => {
			const counts = Object.entries(record.counts).flatMap(([file, count]) => {
				const now = Math.min(count, found.get(key(record.check, file)) ?? 0);
				return now > 0 ? [[file, now] as const] : [];
			});
			return { ...record, counts: Object.fromEntries(counts) };
		});

	const seeded: RatchetRecord[] = [];
	if (seed !== undefined) {
		const counts = new Map<string, number>();
		for (const { check, file } of findings) {
			if (check === seed.check) counts.set(file, (counts.get(file) ?? 0) + 1);
		}
		seeded.push({ ...seed, counts: Object.fromEntries(counts) });
	}

	return [...tightened, ...seeded]
		.map((record) => ({ ...record, counts: sortedCounts(record.counts) }))
		.filter((record) => Object.keys(record.counts).length > 0)
		.sort((a, b) => a.check.localeCompare(b.check));
}

/**
 * The source of `ratcheted.ts` for some records, formatted as Biome would
 * format it, files sorted, so a regenerated record diffs cleanly.
 */
export function renderRatchet(records: readonly RatchetRecord[]): string {
	const header = [
		"/**",
		" * Ratchets: how many findings each file may still have, per check (see",
		" * `AllowlistEntry`). Generated: lower a count by fixing findings, then run",
		" * `deno task readiness:ratchet`; never raise one by hand.",
		" *",
		" * @module",
		" */",
		"",
	];
	if (records.length === 0) {
		return [
			...header,
			'import type { AllowlistEntry } from "./allowlist.ts";',
			"",
			"/** Every ratchet, as allowlist entries. */",
			"export const RATCHETED: readonly AllowlistEntry[] = [];",
			"",
		].join("\n");
	}
	const body = records.flatMap((record) => {
		return [
			"\t...counted({",
			`\t\tcheck: ${JSON.stringify(record.check)},`,
			`\t\tuntil: ${JSON.stringify(record.until)},`,
			"\t\tcounts: {",
			...Object.entries(record.counts).map(([file, count]) => {
				return `\t\t\t${JSON.stringify(file)}: ${count},`;
			}),
			"\t\t},",
			"\t}),",
		];
	});
	return [
		...header,
		'import type { AllowlistEntry } from "./allowlist.ts";',
		'import { counted } from "./ratchet.ts";',
		"",
		"/** Every ratchet, as allowlist entries. */",
		"export const RATCHETED: readonly AllowlistEntry[] = [",
		...body,
		"];",
		"",
	].join("\n");
}

/**
 * The records a `ratcheted.ts` holds, read back from its entries.
 *
 * @param entries - Its `RATCHETED` entries
 * @returns One record per check
 */
export function ratchetRecords(
	entries: readonly AllowlistEntry[],
): RatchetRecord[] {
	const records = new Map<
		CheckId,
		Omit<RatchetRecord, "counts"> & { counts: Counts }
	>();
	for (const { check, file, until, count } of entries) {
		if (count === undefined) continue;
		const record = records.get(check) ?? { check, until, counts: {} };
		record.counts[file] = count;
		records.set(check, record);
	}
	return [...records.values()];
}

type Counts = Record<string, number>;

function sortedCounts(counts: Readonly<Counts>): Counts {
	return Object.fromEntries(
		Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)),
	);
}

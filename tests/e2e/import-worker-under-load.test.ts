/**
 * A CLI import worker under load. A `@sekhmet/job` import job imports a
 * thousand ledger records, each one a `@sekhmet/effect` fiber on a
 * `throttled` scheduler whose step budget caps each turn, with the store
 * the records are written to as the runtime's input. A timer probe, on
 * `@std/testing`'s `FakeTime`, shows the event loop is still served between
 * turns. A record that fails validation fails only its own fiber, and a
 * corrupt record panics only its own. A `@sekhmet/dispatch` controller
 * stands in for SIGINT: the operator presses Ctrl-C while the import runs,
 * its signal (as an `AbortSignal`) cancels every record not yet imported,
 * and a report job that needs the import lists what succeeded, failed,
 * panicked and was cancelled. The recording `@sekhmet/panic` hook hears
 * nothing of the corrupt record's panic (#212).
 *
 * @module
 */

import { DispatchController } from "@sekhmet/dispatch";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import { FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, throttled } from "@sekhmet/effect/scheduler";
import { Err, Ok, Result } from "@sekhmet/enum/result";
import { defineJobs, type Job, runJobs, Succeeded } from "@sekhmet/job";
import { assertEquals } from "@std/assert";
import { FakeTime } from "@std/testing/time";
import { recordingPanicRuntime } from "../support/mod.ts";

/** A ledger record, as the export file holds it. */
interface LedgerRecord {
	/** The record's id, 1-based */
	readonly id: number;
	/** Its amount, in cents; a negative amount fails validation */
	readonly amountCents: number;
	/** Whether the row is corrupt, which the importer has a bug reading */
	readonly corrupt: boolean;
}

/** Where the import writes records: the runtime's input. */
interface Store {
	/** How many rows the importer has read so far */
	rowsRead: number;
	/** The ids of the records written, in order */
	readonly saved: number[];
}

/** Why a record fails validation. */
type Invalid = "negative amount";

/** How a record's import ended. */
type Ending = "succeeded" | "failed" | "panicked" | "cancelled";

/** The ids of the records that ended each way. */
type Tally = { readonly [K in Ending]: readonly number[] };

/** The report the CLI prints once the import stops. */
interface ImportReport {
	/** How many records were written */
	readonly succeeded: number;
	/** The ids of the records that failed validation */
	readonly failed: readonly number[];
	/** The ids of the records whose import panicked */
	readonly panicked: readonly number[];
	/** How many records were cancelled */
	readonly cancelled: number;
}

/** What the import and report jobs share. */
interface ImportMeta {
	/** The records to import */
	readonly records: readonly LedgerRecord[];
	/** The runtime each record's fiber forks on */
	readonly runtime: Runtime<Store>;
	/** Aborts when the operator interrupts the import */
	readonly interrupt: AbortSignal;
}

/** How many records the importer runs per turn of its scheduler. */
const STEP_BUDGET = 50;

/** How many turns the throttled scheduler runs before it yields. */
const TURNS_PER_TICK = 4;

/**
 * A ledger export of `count` records with amounts in cents, where the ids
 * in `invalid` have negative amounts and the one at `corrupt` is corrupt.
 */
function ledgerExport({
	count,
	invalid = [],
	corrupt,
}: {
	readonly count: number;
	readonly invalid?: readonly number[];
	readonly corrupt?: number;
}): LedgerRecord[] {
	return Array.from({ length: count }, (_, index) => {
		const id = index + 1;
		const amountCents = invalid.includes(id) ? -id : id * 100;
		return { id, amountCents, corrupt: id === corrupt };
	});
}

/** A fresh, empty store. */
function emptyStore(): Store {
	return { rowsRead: 0, saved: [] };
}

/**
 * A runtime on `store` whose scheduler runs {@link TURNS_PER_TICK} turns of
 * `stepBudget` fibers each before it yields to the event loop.
 */
function throttledRuntime({
	store,
	stepBudget,
}: {
	readonly store: Store;
	readonly stepBudget: number;
}): Runtime<Store> {
	const scheduler = new Scheduler({
		schedule: throttled({ turnsPerTick: TURNS_PER_TICK }),
		stepBudget,
	});
	return new Runtime<Store>({ input: store, config: { scheduler } });
}

/**
 * Imports one record into the store it reads from its input: a negative
 * amount is a typed failure, and a corrupt row throws, as a bug in the
 * reader would.
 */
function importRecord(record: LedgerRecord): Effect<Store, number, Invalid> {
	return new Effect<Store, number, Invalid>((store) => {
		store.rowsRead++;
		if (record.corrupt) throw new Error(`cannot read row ${record.id}`);
		if (record.amountCents < 0) return Ready(Err(Failed("negative amount")));
		store.saved.push(record.id);
		return Ready(Ok(record.id));
	});
}

/** A record's id, and its fiber's result as a main `Result`. */
interface RecordResult {
	/** The record's id */
	readonly id: number;
	/** How its fiber ended */
	readonly result: Result<number, FiberError<Invalid>>;
}

/** Waits for a record's fiber, and reads its result as main values. */
function settled({
	id,
	fiber,
}: {
	readonly id: number;
	readonly fiber: Fiber<Store, number, Invalid>;
}): Promise<RecordResult> {
	return new Promise((resolve) => {
		fiber.join((result) => {
			resolve({
				id,
				result: Result.fromMini(result).mapErr(FiberError.fromMini),
			});
		});
	});
}

/** How a record's import ended, read from its fiber's result. */
function endingOf(result: Result<number, FiberError<Invalid>>): Ending {
	if (result.isOk()) return "succeeded";
	const error = result.unwrapErr();
	if (error.isFailed()) return "failed";
	if (error.isPanicked()) return "panicked";
	return "cancelled";
}

/** Sorts the records by how their imports ended. */
function tallyOf(results: readonly RecordResult[]): Tally {
	const tally: { [K in Ending]: number[] } = {
		succeeded: [],
		failed: [],
		panicked: [],
		cancelled: [],
	};
	for (const { id, result } of results) tally[endingOf(result)].push(id);
	return tally;
}

/**
 * The import and report jobs. The import forks one fiber per record,
 * cancels them all when the operator interrupts, and tallies how each one
 * ended; the report needs the import and summarizes its tally.
 */
function importJobs(): {
	readonly importing: Job<Tally, ImportMeta>;
	readonly report: Job<ImportReport, ImportMeta>;
} {
	const { job } = defineJobs((_meta: ImportMeta) => ({}));
	const importing = job({
		name: "import",
		run: async (r) => {
			const fibers = r.meta.records.map((record) => {
				const fiber = fork(r.meta.runtime, importRecord(record));
				return { id: record.id, fiber };
			});
			const cancelAll = (): void => {
				for (const { fiber } of fibers) fiber.cancel();
			};
			r.meta.interrupt.addEventListener("abort", cancelAll);
			r.cleanup.defer(() => {
				r.meta.interrupt.removeEventListener("abort", cancelAll);
			});
			return tallyOf(await Promise.all(fibers.map(settled)));
		},
	});
	const report = job({
		name: "report",
		plan: (p) => ({ tally: p.needs(importing) }),
		run: (_r, { tally }) => {
			return {
				succeeded: tally.succeeded.length,
				failed: tally.failed,
				panicked: tally.panicked,
				cancelled: tally.cancelled.length,
			};
		},
	});
	return { importing, report };
}

/**
 * A 0 ms timer that re-arms itself, so it ticks each time the importer
 * leaves the event loop free. Each tick logs the rows read so far and
 * calls `onTick` with the tick's number; the probe stops once a tick sees
 * no row read since the one before, as the import has gone quiet.
 *
 * @returns The rows read at each tick, in order
 */
function eventLoopProbe({
	store,
	onTick,
}: {
	readonly store: Store;
	readonly onTick: (tick: number) => void;
}): readonly number[] {
	const ticks: number[] = [];
	setTimeout(tick, 0);
	function tick(): void {
		const quiet = ticks.at(-1) === store.rowsRead;
		ticks.push(store.rowsRead);
		onTick(ticks.length);
		if (!quiet) setTimeout(tick, 0);
	}
	return ticks;
}

/**
 * Runs every pending timer, flushing microtasks before each, until none is
 * left, so work that hops through promises and 0 ms timers settles.
 */
async function settle(time: FakeTime): Promise<void> {
	do {
		await time.runMicrotasks();
	} while (time.next());
}

Deno.test("an import under load keeps the event loop served, contains a poison record, and reports what SIGINT cancelled", async () => {
	// Given: fake time, a recording panic hook, and an export of a thousand
	// records, two of them invalid and one corrupt
	/** The records in the export. */
	const RECORD_COUNT = 1_000;

	/** The records with negative amounts. */
	const INVALID = [7, 42];

	/** The record the reader has a bug on. */
	const CORRUPT = 13;

	/** The rows the importer reads between two ticks of the event loop. */
	const ROWS_PER_TICK = STEP_BUDGET * TURNS_PER_TICK;

	/** The probe's tick on which the operator presses Ctrl-C. */
	const SIGINT_TICK = 3;

	/** The rows read when Ctrl-C arrives: two ticks' worth. */
	const READ_AT_SIGINT = ROWS_PER_TICK * (SIGINT_TICK - 1);

	using time = new FakeTime();
	const { panics, reported } = recordingPanicRuntime();
	const records = ledgerExport({
		count: RECORD_COUNT,
		invalid: INVALID,
		corrupt: CORRUPT,
	});
	const store = emptyStore();
	const runtime = throttledRuntime({ store, stepBudget: STEP_BUDGET });

	// Given: SIGINT as a controller, handed to the jobs as an AbortSignal,
	// and a probe on whose third tick the operator presses Ctrl-C
	const sigint = new DispatchController<string>({ panics });
	const ticks = eventLoopProbe({
		store,
		onTick: (tick) => {
			if (tick === SIGINT_TICK) sigint.dispatch("SIGINT");
		},
	});

	// When: the import and its report run until the import stops
	const { report } = importJobs();
	const running = runJobs({
		jobs: { report },
		meta: { records, runtime, interrupt: sigint.signal.toAbortSignal() },
	});
	await settle(time);
	const { outcomes } = (await running).unwrap();

	// Then: the event loop got a tick every ROWS_PER_TICK rows, until Ctrl-C
	// stopped the import and the next tick found it quiet
	assertEquals(
		ticks,
		[0, ROWS_PER_TICK, READ_AT_SIGINT, READ_AT_SIGINT],
		"the probe should tick every few turns, not only after the import",
	);

	// Then: the report lists the invalid and corrupt records, and every
	// record not read before Ctrl-C as cancelled
	assertEquals(
		outcomes.report,
		Succeeded({
			succeeded: READ_AT_SIGINT - INVALID.length - 1,
			failed: INVALID,
			panicked: [CORRUPT],
			cancelled: RECORD_COUNT - READ_AT_SIGINT,
		}),
		"the report should count what succeeded and was cancelled, and list what failed and panicked",
	);

	// Then: no cancelled record was read, and every valid one read was saved
	assertEquals(
		store.rowsRead,
		READ_AT_SIGINT,
		"a record cancelled before its turn should never be read",
	);

	assertEquals(
		store.saved.length,
		READ_AT_SIGINT - INVALID.length - 1,
		"every valid record read before Ctrl-C should be saved",
	);

	// Then: nothing reached the panic hook, not even the corrupt record's
	// panic. Pinned: effect has no panic boundary to report it to (#212).
	assertEquals(
		reported,
		[],
		"the corrupt record's panic currently reaches no panic hook",
	);
});

Deno.test({
	name: "a throttled scheduler that has run before still reads no row before it first yields (ignored until #222)",
	ignore: true,
	fn: async () => {
		// Given: fake time, and a worker on a throttled scheduler that runs
		// one fiber per turn
		/** The batches the worker imports, one after another. */
		const BATCHES = 3;

		/** The records in each batch. */
		const BATCH_SIZE = 3;

		using time = new FakeTime();
		const store = emptyStore();
		const runtime = throttledRuntime({ store, stepBudget: 1 });

		// When: it imports each batch after the one before has finished,
		// noting the rows read before forking returned
		const readWhileForking: number[] = [];
		for (let batch = 0; batch < BATCHES; batch++) {
			const before = store.rowsRead;
			for (const record of ledgerExport({ count: BATCH_SIZE })) {
				fork(runtime, importRecord(record));
			}
			readWhileForking.push(store.rowsRead - before);
			await settle(time);
		}

		// Then: like the first, no later batch read a row before forking
		// returned; today they read 1, then 2, as turnIndex carries over
		assertEquals(
			readWhileForking,
			Array.from({ length: BATCHES }, () => 0),
			"every batch should start on a yield, whatever ran before it",
		);
	},
});

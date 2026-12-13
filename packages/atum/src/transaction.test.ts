/**
 * The transaction: queued work runs when the outermost level returns, a
 * pass can queue more, a deferred flush waits for its scheduler, and a
 * flush past its pass limit panics with `atum/RunawayFlush`.
 */

import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { assertEquals, assertThrows } from "@std/assert";
import {
	enqueue,
	FLUSH_PASS_LIMIT,
	type QueuedWork,
	type Transaction,
	transact,
	transaction,
} from "./transaction.ts";

/** Work that appends `name` to `log` when it runs, and `dropped` when dropped. */
function logged({
	name,
	log,
	after = () => {},
}: {
	readonly name: string;
	readonly log: string[];
	readonly after?: () => void;
}): QueuedWork {
	return {
		run: () => {
			log.push(name);
			after();
		},
		drop: () => void log.push(`${name} dropped`),
	};
}

Deno.test("queued work runs when the outermost level returns", () => {
	// Given: an idle transaction and a log
	const t: Transaction = transaction(undefined);
	const log: string[] = [];

	// When: work is queued two levels deep
	transact({
		transaction: t,
		run: () => {
			transact({
				transaction: t,
				run: () =>
					enqueue({ transaction: t, work: logged({ name: "a", log }) }),
			});
			log.push("inner returned");
		},
	});

	// Then: it ran after the outer level, not the inner one
	assertEquals(
		log,
		["inner returned", "a"],
		"work should wait for the outermost level",
	);
});

Deno.test("work a pass queues runs in the next pass of the same flush", () => {
	// Given: work that queues more work when it runs
	const t = transaction(undefined);
	const log: string[] = [];
	const second = logged({ name: "second", log });
	const first = logged({
		name: "first",
		log,
		after: () => enqueue({ transaction: t, work: second }),
	});

	// When: the first is queued in a transaction
	transact({
		transaction: t,
		run: () => enqueue({ transaction: t, work: first }),
	});

	// Then: both ran before the transaction returned
	assertEquals(log, ["first", "second"], "the flush should loop until empty");
});

Deno.test("a deferred flush waits for its scheduler", () => {
	// Given: a transaction whose flushes are held until released
	const held: (() => void)[] = [];
	const t = transaction((flush) => void held.push(flush));
	const log: string[] = [];

	// When: work is queued twice, then the held flush released
	transact({
		transaction: t,
		run: () => enqueue({ transaction: t, work: logged({ name: "a", log }) }),
	});
	transact({
		transaction: t,
		run: () => enqueue({ transaction: t, work: logged({ name: "b", log }) }),
	});
	const beforeRelease = [...log];
	for (const flush of held) flush();

	// Then: one flush was scheduled, and it ran both
	assertEquals(beforeRelease, [], "nothing should run before the scheduler");

	assertEquals(held.length, 1, "one flush should be scheduled at a time");

	assertEquals(log, ["a", "b"], "the released flush should run both");
});

Deno.test("a flush past its pass limit drops its queue and panics", () => {
	// Given: work that queues itself every time it runs
	const t = transaction(undefined);
	const log: string[] = [];
	const forever: QueuedWork = {
		run: () => {
			log.push("ran");
			enqueue({ transaction: t, work: forever });
		},
		drop: () => void log.push("dropped"),
	};

	// When: it is queued
	const panic = assertThrows(
		() =>
			transact({
				transaction: t,
				run: () => enqueue({ transaction: t, work: forever }),
			}),
		Panic,
		undefined,
		"a runaway flush should panic",
	);

	// Then: it ran once per pass, was dropped, and the realm is idle again
	assertEquals(
		readIssue(panic.cause)?.code(),
		"atum/RunawayFlush",
		"the panic should carry atum/RunawayFlush",
	);

	assertEquals(
		log.filter((entry) => entry === "ran").length,
		FLUSH_PASS_LIMIT,
		"the work should run once per allowed pass",
	);

	assertEquals(log.at(-1), "dropped", "the queued work should be dropped");

	assertEquals(
		[t.depth, t.flushing, t.queue.length],
		[0, false, 0],
		"the transaction should be idle after the panic",
	);
});

Deno.test("a level that throws doesn't flush, and leaves its work queued", () => {
	// Given: a level that queues work, then throws
	const t = transaction(undefined);
	const log: string[] = [];

	// When: it runs, then a later level returns
	assertThrows(
		() => {
			transact({
				transaction: t,
				run: () => {
					enqueue({ transaction: t, work: logged({ name: "a", log }) });
					throw new Error("bail");
				},
			});
		},
		Error,
		"bail",
		"the level's throw should propagate",
	);
	const afterThrow = [...log];
	transact({ transaction: t, run: () => {} });

	// Then: the work waited for the next level that returned
	assertEquals(afterThrow, [], "a level that threw should not flush");

	assertEquals(log, ["a"], "the next level should flush the queued work");
});

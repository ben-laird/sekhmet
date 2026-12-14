/**
 * The flush: settling runs the queued work, a pass can queue more, a
 * deferred flush waits for its scheduler (and for an open transaction it
 * is told to wait for), owners run before the work they own (the flush
 * counts the queued works that own something, so it walks up only while
 * one does), and a flush past its pass limit panics with
 * `atum/RunawayFlush`.
 */

import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { assertEquals, assertThrows } from "@std/assert";
import {
	enqueue,
	FLUSH_PASS_LIMIT,
	type Flush,
	flushState,
	type OwnerWork,
	ownerQueue,
	type QueuedWork,
	settle,
} from "./flush.ts";

/**
 * Work that appends `name` to `log` when it runs, and `dropped` when
 * dropped. It counts as queued, in `flush`'s count of queued owners, from
 * when it is made until it runs, and its `owner` counts it as owned.
 */
function logged({
	name,
	log,
	after = () => {},
	owner,
	flush = flushState(undefined),
}: {
	readonly name: string;
	readonly log: string[];
	readonly after?: () => void;
	readonly owner?: OwnerWork;
	readonly flush?: Flush;
}): OwnerWork {
	const queue = ownerQueue(flush);
	queue.setQueued(true);
	owner?.adopt();
	return {
		run: () => {
			queue.setQueued(false);
			log.push(name);
			after();
		},
		drop: () => void log.push(`${name} dropped`),
		owner,
		isQueued: queue.isQueued,
		adopt: queue.adopt,
	};
}

/** Settles `flush` with no transaction to wait for. */
function settleNow(flush: Flush): void {
	settle({ flush, postpone: () => false });
}

Deno.test("settling runs the queued work in the order it was queued", () => {
	// Given: two pieces of work queued
	const flush = flushState(undefined);
	const log: string[] = [];
	enqueue({ flush, work: logged({ name: "a", log }) });
	enqueue({ flush, work: logged({ name: "b", log }) });

	// When: the flush settles
	settleNow(flush);

	// Then: both ran, in order, and the queue is empty
	assertEquals(log, ["a", "b"], "the work should run in queue order");

	assertEquals(flush.queue.length, 0, "the queue should be empty after");
});

Deno.test("work a pass queues runs in the next pass of the same flush", () => {
	// Given: work that queues more work when it runs
	const flush = flushState(undefined);
	const log: string[] = [];
	const second = logged({ name: "second", log });
	const first = logged({
		name: "first",
		log,
		after: () => {
			enqueue({ flush, work: second });
			// A settle during the flush leaves the work to the running flush
			settleNow(flush);
		},
	});
	enqueue({ flush, work: first });

	// When: the flush settles
	settleNow(flush);

	// Then: both ran before it returned, once each
	assertEquals(log, ["first", "second"], "the flush should loop until empty");
});

Deno.test("a pass runs queued owners before the work they own, outermost first", () => {
	// Given: a child queued before its parent, and the parent before the grandparent
	const flush = flushState(undefined);
	const log: string[] = [];
	const grandparent = logged({ name: "grandparent", log, flush });
	const parent = logged({ name: "parent", log, owner: grandparent, flush });
	const child = logged({ name: "child", log, owner: parent, flush });
	enqueue({ flush, work: child });
	enqueue({ flush, work: parent });
	enqueue({ flush, work: grandparent });

	// When: the flush settles
	settleNow(flush);

	// Then: each ran once, owners first
	assertEquals(
		log,
		["grandparent", "parent", "child"],
		"owners should run before what they own, once each",
	);

	assertEquals(flush.queuedOwners, 0, "no queued owner should be left");
});

Deno.test("an owner counts as a queued owner while it is queued and owns something", () => {
	// Given: an owner's queue state
	const flush = flushState(undefined);
	const owner = ownerQueue(flush);

	// When: it is queued, adopts a work, and the work is released twice
	owner.setQueued(true);
	const queuedAlone = flush.queuedOwners;
	const release = owner.adopt();
	const queuedOwning = flush.queuedOwners;
	release();
	release();
	const afterRelease = flush.queuedOwners;
	owner.adopt();
	owner.setQueued(false);

	// Then: it counted only while both held, and a second release did nothing
	assertEquals(
		[queuedAlone, queuedOwning, afterRelease, flush.queuedOwners],
		[0, 1, 0, 0],
		"the count should follow queued and owning together",
	);
});

Deno.test("an owner that isn't queued doesn't run for its child", () => {
	// Given: a child queued under an owner that already ran
	const flush = flushState(undefined);
	const log: string[] = [];
	const parent = logged({ name: "parent", log, flush });
	parent.run();
	enqueue({
		flush,
		work: logged({ name: "child", log, owner: parent, flush }),
	});

	// When: the flush settles
	settleNow(flush);

	// Then: only the child ran this time
	assertEquals(
		log,
		["parent", "child"],
		"an owner with nothing queued should not run again",
	);
});

Deno.test("a deferred flush waits for its scheduler", () => {
	// Given: a flush whose runs are held until released
	const held: (() => void)[] = [];
	const flush = flushState((run) => void held.push(run));
	const log: string[] = [];

	// When: work is queued and settled twice, then the held flush released
	enqueue({ flush, work: logged({ name: "a", log }) });
	settleNow(flush);
	enqueue({ flush, work: logged({ name: "b", log }) });
	settleNow(flush);
	const beforeRelease = [...log];
	for (const run of held) run();

	// Then: one flush was scheduled, and it ran both
	assertEquals(beforeRelease, [], "nothing should run before the scheduler");

	assertEquals(held.length, 1, "one flush should be scheduled at a time");

	assertEquals(log, ["a", "b"], "the released flush should run both");
});

Deno.test("a deferred flush that arrives while it must wait runs nothing", () => {
	// Given: a held flush, settled while a transaction is said to be open
	const held: (() => void)[] = [];
	const flush = flushState((run) => void held.push(run));
	const log: string[] = [];
	enqueue({ flush, work: logged({ name: "a", log }) });
	settle({ flush, postpone: () => true });

	// When: the held flush arrives
	for (const run of held) run();

	// Then: the work is still queued, for the transaction's commit to settle
	assertEquals(log, [], "a postponed flush should run nothing");

	assertEquals(flush.queue.length, 1, "the work should stay queued");

	assertEquals(flush.scheduled, false, "a later settle may schedule again");
});

Deno.test("a flush past its pass limit drops its queue and panics", () => {
	// Given: work that queues itself every time it runs
	const flush = flushState(undefined);
	const log: string[] = [];
	const forever: QueuedWork = {
		run: () => {
			log.push("ran");
			enqueue({ flush, work: forever });
		},
		drop: () => void log.push("dropped"),
		owner: undefined,
		isQueued: () => false,
	};
	enqueue({ flush, work: forever });

	// When: the flush settles
	const panic = assertThrows(
		() => settleNow(flush),
		Panic,
		undefined,
		"a runaway flush should panic",
	);

	// Then: it ran once per pass, was dropped, and the flush is idle again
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
		[flush.flushing, flush.queue.length],
		[false, 0],
		"the flush should be idle after the panic",
	);
});

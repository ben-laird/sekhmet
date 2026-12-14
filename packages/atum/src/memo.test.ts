/**
 * `memo`: a lazy derived value. It computes nothing until read, caches what
 * it computed, recomputes only when a source changed (asking its sources
 * in the order it read them), and an equal recompute stops the change from
 * going further. A compute that throws caches its panic as it would a
 * value. Counting compute calls shows each of these.
 */

import { None, type Option, Some } from "@sekhmet/enum/option";
import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { memo } from "./memo.ts";
import { type Realm, realm } from "./realm.ts";
import { untrack } from "./scope.ts";
import { type SignalReader, signal } from "./signal.ts";

/** A fresh realm whose panics are reported to nobody. */
function quietRealm(): Realm {
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	return realm({ panics });
}

/** What `work` throws, or `undefined` when it returns. */
function thrownBy(work: () => unknown): unknown {
	try {
		work();
		return undefined;
	} catch (thrown: unknown) {
		return thrown;
	}
}

/** A memo that counts how many times it computed, in `calls.count`. */
function countedMemo<T>({
	realm,
	compute,
}: {
	readonly realm: Realm;
	readonly compute: () => T;
}): { readonly memo: SignalReader<T>; readonly calls: { count: number } } {
	const calls = { count: 0 };
	const counted = memo({
		realm,
		compute: () => {
			calls.count++;
			return compute();
		},
	});
	return { memo: counted, calls };
}

Deno.test("a memo computes nothing until it is read, then caches", () => {
	// Given: a memo over a signal
	const world = quietRealm();
	const width = signal({ realm: world, initial: 3 });
	const area = countedMemo({
		realm: world,
		compute: () => width.reader.get() ** 2,
	});

	// When: nothing reads it, then it is read twice
	const before = area.calls.count;
	const reads = [area.memo.get(), area.memo.get()];

	// Then: it computed once, on the first read
	assertEquals(before, 0, "an unread memo should not compute");

	assertEquals(reads, [9, 9], "both reads should see the square");

	assertEquals(area.calls.count, 1, "the second read should use the cache");
});

Deno.test("a chain of memos reads through to the signal", () => {
	// Given: s → doubled → plusOne
	const world = quietRealm();
	const s = signal({ realm: world, initial: 1 });
	const doubled = countedMemo({
		realm: world,
		compute: () => s.reader.get() * 2,
	});
	const plusOne = countedMemo({
		realm: world,
		compute: () => doubled.memo.get() + 1,
	});

	// When: the end is read, the signal set, and the end read again
	const first = plusOne.memo.get();
	s.writer.set(5);
	const second = plusOne.memo.get();

	// Then: each link recomputed once per change
	assertEquals([first, second], [3, 11], "the chain should follow the signal");

	assertEquals(
		[doubled.calls.count, plusOne.calls.count],
		[2, 2],
		"each link should compute once per change",
	);
});

Deno.test("a diamond reads a consistent pair, computing each side once", () => {
	/** What `a` multiplies `s` by. */
	const A_FACTOR = 10;

	/** What `b` multiplies `s` by. */
	const B_FACTOR = 100;

	/** The value `s` changes to. */
	const NEXT = 2;

	// Given: s → a and b → pair
	const world = quietRealm();
	const s = signal({ realm: world, initial: 1 });
	const a = countedMemo({
		realm: world,
		compute: () => s.reader.get() * A_FACTOR,
	});
	const b = countedMemo({
		realm: world,
		compute: () => s.reader.get() * B_FACTOR,
	});
	const pair = countedMemo({
		realm: world,
		compute: () => `${a.memo.get()},${b.memo.get()}`,
	});

	// When: the pair is read, the signal set, and the pair read again
	const before = pair.memo.get();
	s.writer.set(NEXT);
	const after = pair.memo.get();

	// Then: the pair is consistent each time, and nothing computed twice
	assertEquals(
		[before, after],
		[`${A_FACTOR},${B_FACTOR}`, `${NEXT * A_FACTOR},${NEXT * B_FACTOR}`],
		"the pair should never mix two versions of s",
	);

	assertEquals(
		[a.calls.count, b.calls.count, pair.calls.count],
		[2, 2, 2],
		"each node should compute once per change",
	);
});

Deno.test("an equal recompute cuts the change off", () => {
	// Given: s → parity (s % 2) → label, read once
	const world = quietRealm();
	const s = signal({ realm: world, initial: 1 });
	const parity = countedMemo({
		realm: world,
		compute: () => s.reader.get() % 2,
	});
	const label = countedMemo({
		realm: world,
		compute: () => (parity.memo.get() === 0 ? "even" : "odd"),
	});
	label.memo.get();

	// When: s moves to another odd number, and the label is read
	s.writer.set(3);
	const read = label.memo.get();

	// Then: parity recomputed to the same value, so the label didn't run
	assertEquals(read, "odd", "the label should still read odd");

	assertEquals(parity.calls.count, 2, "parity should recompute for the write");

	assertEquals(
		label.calls.count,
		1,
		"the label should not recompute when parity didn't change",
	);
});

Deno.test("a memo sees its previous value, None the first time", () => {
	// Given: a memo that records what it was handed
	const world = quietRealm();
	const s = signal({ realm: world, initial: 1 });
	const handed: Option<number>[] = [];
	const total = memo<number>({
		realm: world,
		compute: (previous) => {
			handed.push(previous);
			return previous.unwrapOr(0) + s.reader.get();
		},
	});

	// When: it is read, the signal set, and read again
	total.get();
	s.writer.set(2);
	const read = total.get();

	// Then: it was handed None, then its first value
	assertEquals(read, 3, "the memo should add to its previous value");

	assertEquals(
		handed,
		[None(), Some(1)],
		"the memo should be handed None, then its previous value",
	);
});

Deno.test("peek and untrack read without making a source", () => {
	// Given: a memo that tracks one signal and peeks and untracks two others
	const world = quietRealm();
	const tracked = signal({ realm: world, initial: "a" });
	const peeked = signal({ realm: world, initial: 1 });
	const untracked = signal({ realm: world, initial: true });
	const read = countedMemo({
		realm: world,
		compute: () => {
			const flag = untrack({
				realm: world,
				read: () => untracked.reader.get(),
			});
			return `${tracked.reader.get()}${peeked.reader.peek()}${flag}`;
		},
	});
	read.memo.get();

	// When: only the peeked and untracked signals change
	peeked.writer.set(2);
	untracked.writer.set(false);
	const stale = read.memo.get();

	// Then: the memo didn't recompute, so it still reads the old values
	assertEquals(stale, "a1true", "untracked changes should not recompute");

	assertEquals(read.calls.count, 1, "the memo should have computed once");
});

Deno.test("an unread memo revalidates by pulling, recomputing only on change", () => {
	// Given: a memo over one signal, read once, and an unrelated signal
	const world = quietRealm();
	const s = signal({ realm: world, initial: 1 });
	const other = signal({ realm: world, initial: 0 });
	const doubled = countedMemo({
		realm: world,
		compute: () => s.reader.get() * 2,
	});
	doubled.memo.get();

	// When: the unrelated signal changes, then its own
	other.writer.set(1);
	const afterOther = doubled.memo.get();
	s.writer.set(2);
	const afterOwn = doubled.memo.get();

	// Then: the unrelated write cost a check, not a recompute
	assertEquals([afterOther, afterOwn], [2, 4], "the memo should follow s");

	assertEquals(
		doubled.calls.count,
		2,
		"only the write to its own source should recompute it",
	);
});

Deno.test("a memo that reads itself panics with atum/CircularMemo", () => {
	// Given: a memo whose compute reads the memo
	const world = quietRealm();
	const holder: { self?: SignalReader<number> } = {};
	const loop = memo({
		realm: world,
		compute: () => (holder.self?.get() ?? 0) + 1,
	});
	holder.self = loop;

	// When: it is read
	const panic = assertThrows(
		() => loop.get(),
		Panic,
		undefined,
		"a self-read should panic",
	);

	// Then: the panic carries atum/CircularMemo
	assertEquals(
		readIssue(panic.cause)?.code(),
		"atum/CircularMemo",
		"the panic should carry atum/CircularMemo",
	);
});

Deno.test("a compute that throws caches a Panic holding its throw, until a source changes", () => {
	/** The square root the memo computes once `s` is fixed. */
	const ROOT = 3;

	// Given: a memo that throws while its signal is negative, counting its computes
	const world = quietRealm();
	const s = signal({ realm: world, initial: -ROOT });
	let computes = 0;
	const root = memo({
		realm: world,
		compute: () => {
			computes++;
			const value = s.reader.get();
			if (value < 0) throw new RangeError("negative");
			return Math.sqrt(value);
		},
	});

	// When: it is read twice while negative, then the signal fixed, and read again
	const first = thrownBy(() => root.get());
	const second = thrownBy(() => root.get());
	const computedWhileNegative = computes;
	s.writer.set(ROOT ** 2);
	const read = root.get();

	// Then: one compute, one panic for both reads, holding the RangeError; then a recompute
	assert(
		first instanceof Panic && first.cause instanceof RangeError,
		"the read should throw a Panic whose cause is the compute's throw",
	);

	assert(
		first === second,
		"the second read should rethrow the very same panic",
	);

	assertEquals(
		computedWhileNegative,
		1,
		"the second read should not recompute",
	);

	assertEquals(read, ROOT, "a source's change should recompute it");
});

Deno.test("peek rethrows a cached panic too", () => {
	// Given: a memo whose compute throws, read once
	const world = quietRealm();
	const failing = memo<number>({
		realm: world,
		compute: () => {
			throw new RangeError("always");
		},
	});
	const read = thrownBy(() => failing.get());

	// When: it is peeked
	const peeked = thrownBy(() => failing.peek());

	// Then: peek met the same panic
	assert(read instanceof Panic, "the read should throw a Panic");

	assert(peeked === read, "peek should rethrow the cached panic");
});

Deno.test("a memo whose source rethrows the same panic keeps its version", () => {
	// Given: a memo over a panicked memo and a second signal, and a memo reading it, counting its computes
	const world = quietRealm();
	const other = signal({ realm: world, initial: 1 });
	const failing = memo<number>({
		realm: world,
		compute: () => {
			throw new RangeError("always");
		},
	});
	const sum = memo({
		realm: world,
		compute: () => failing.get() + other.reader.get(),
	});
	let downstream = 0;
	const label = memo({
		realm: world,
		compute: () => {
			downstream++;
			return thrownBy(() => sum.get()) === undefined ? "ok" : "error";
		},
	});
	label.get();

	// When: the second signal changes, so `sum` recomputes and rethrows the same panic
	other.writer.set(2);
	label.get();

	// Then: `sum` kept its version, so `label` validated without recomputing
	assertEquals(downstream, 1, "the very same panic should change nothing");
});

Deno.test("an equals that throws is cached as the compute's panic", () => {
	// Given: a memo whose equals throws, cached once
	const world = quietRealm();
	const s = signal({ realm: world, initial: 1 });
	let computes = 0;
	const tens = memo({
		realm: world,
		compute: () => {
			computes++;
			return s.reader.get() * 10;
		},
		equals: () => {
			throw new RangeError("cannot compare");
		},
	});
	tens.get();

	// When: a write makes it recompute, and it is read twice
	s.writer.set(2);
	const reads = [thrownBy(() => tens.get()), thrownBy(() => tens.get())];

	// Then: both reads met one panic from one recompute
	assert(reads[0] instanceof Panic, "the equals' throw should be a Panic");

	assert(reads[0] === reads[1], "both reads should meet the same panic");

	assertEquals(computes, 2, "the cached panic should spare a recompute");
});

/** A realm whose panic hook collects what it reports, and the reports. */
function reportingRealm(): {
	readonly world: Realm;
	readonly reports: unknown[];
} {
	const panics = definePanicRuntime();
	const reports: unknown[] = [];
	panics.setHook(({ payload }) => void reports.push(payload));
	return { world: realm({ panics }), reports };
}

Deno.test("a memo that reads itself computes once per change, reported once", () => {
	/** What the memo computes once it stops reading itself. */
	const SETTLED = 5;

	// Given: a detached memo that reads itself while `loops` is true, read once
	const { world, reports } = reportingRealm();
	const loops = signal({ realm: world, initial: true });
	const unrelated = signal({ realm: world, initial: 0 });
	const holder: { self?: SignalReader<number> } = {};
	let computes = 0;
	const loop = memo({
		realm: world,
		compute: () => {
			computes++;
			return loops.reader.get() ? (holder.self?.get() ?? 0) + 1 : SETTLED;
		},
	});
	holder.self = loop;
	const first = thrownBy(() => loop.get());

	// When: an unrelated signal is written and it is read again, then it stops looping
	unrelated.writer.set(1);
	const second = thrownBy(() => loop.get());
	const computedWhileLooping = computes;
	loops.writer.set(false);
	const settled = loop.get();

	// Then: one compute and one report for the loop, the same panic twice, then a recompute
	assert(first instanceof Panic, "a self-read should panic");

	assert(second === first, "an unrelated write should keep the cached panic");

	assertEquals(computedWhileLooping, 1, "the loop should compute once");

	assertEquals(reports, [first], "the panic should be reported once");

	assertEquals(
		settled,
		SETTLED,
		"a change to what it read should recompute it",
	);

	assertEquals(computes, 2, "the change should cost one compute");
});

Deno.test("two memos in a cycle compute once per change, reported once", () => {
	/** What `a` computes once it stops reading `b`. */
	const A_ALONE = 10;

	/** What `b` adds to `a`. */
	const B_OFFSET = 100;

	// Given: `a` reads `b` while `cycles` is true, and `b` reads `a`; `a` read once
	const { world, reports } = reportingRealm();
	const cycles = signal({ realm: world, initial: true });
	const unrelated = signal({ realm: world, initial: 0 });
	const holder: { b?: SignalReader<number> } = {};
	const computes = { a: 0, b: 0 };
	const a = memo({
		realm: world,
		compute: () => {
			computes.a++;
			return cycles.reader.get() ? (holder.b?.get() ?? 0) + 1 : A_ALONE;
		},
	});
	const b = memo({
		realm: world,
		compute: () => {
			computes.b++;
			return a.get() + B_OFFSET;
		},
	});
	holder.b = b;
	const first = thrownBy(() => a.get());

	// When: unrelated writes come between reads of each, then the cycle breaks
	unrelated.writer.set(1);
	const again = thrownBy(() => a.get());
	unrelated.writer.set(2);
	const fromB = thrownBy(() => b.get());
	const whileCycling = { ...computes };
	cycles.writer.set(false);
	const broken = b.get();

	// Then: one compute each and one report for the cycle, one panic for every read
	assert(first instanceof Panic, "a cycle should panic");

	assert(
		again === first && fromB === first,
		"every read should meet the one panic",
	);

	assertEquals(whileCycling, { a: 1, b: 1 }, "each memo should compute once");

	assertEquals(reports, [first], "the panic should be reported once");

	assertEquals(
		broken,
		A_ALONE + B_OFFSET,
		"breaking the cycle should recompute both",
	);

	assertEquals(
		computes,
		{ a: 2, b: 2 },
		"the change should cost one compute each",
	);
});

/**
 * `memo`: a lazy derived value. It computes nothing until read, caches what
 * it computed, recomputes only when a source changed (asking its sources
 * in the order it read them), and an equal recompute stops the change from
 * going further. Counting compute calls shows each of these.
 */

import { None, type Option, Some } from "@sekhmet/enum/option";
import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assertEquals, assertThrows } from "@std/assert";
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

Deno.test("a compute that throws is retried on the next read", () => {
	/** The square root the memo computes once `s` is fixed. */
	const ROOT = 3;

	// Given: a memo that throws while its signal is negative
	const world = quietRealm();
	const s = signal({ realm: world, initial: -ROOT });
	const root = memo({
		realm: world,
		compute: () => {
			const value = s.reader.get();
			if (value < 0) throw new RangeError("negative");
			return Math.sqrt(value);
		},
	});

	// When: it is read while negative, then the signal fixed, and read again
	assertThrows(
		() => root.get(),
		RangeError,
		"negative",
		"the compute's throw should reach the reader",
	);

	s.writer.set(ROOT ** 2);
	const read = root.get();

	// Then: the second read recomputed
	assertEquals(read, ROOT, "a failed compute should be retried");
});

/** Reads `memo`, saying `"threw"` instead of its `RangeError`. */
function readOrThrew(memo: { readonly get: () => number }): number | "threw" {
	try {
		return memo.get();
	} catch (error) {
		if (error instanceof RangeError) return "threw";
		throw error;
	}
}

Deno.test("a detached memo whose compute threw never serves its old cache", () => {
	/** The value of `s` at which the memo's compute throws. */
	const FAILING = 2;

	// Given: an unobserved memo, cached, whose compute throws while `s` is 2
	const world = quietRealm();
	const s = signal({ realm: world, initial: 1 });
	const tens = memo({
		realm: world,
		compute: () => {
			const value = s.reader.get();
			if (value === FAILING) throw new RangeError("failing");
			return value * 10;
		},
	});
	tens.get();

	// When: `s` becomes 2 and the memo is read twice
	s.writer.set(FAILING);
	const reads = [readOrThrew(tens), readOrThrew(tens)];

	// Then: both reads recomputed and threw
	assertEquals(
		reads,
		["threw", "threw"],
		"the second read should recompute, not serve the stale cache",
	);
});

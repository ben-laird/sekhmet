/**
 * atum in a transaction. A realm made with a `@sekhmet/seshat` context
 * joins every `transact` on it: writes inside are tentative (reads see
 * them, effects wait), an `Err` or a throw puts every signal and memo
 * back and runs no effect, a savepoint that aborts undoes only its own
 * writes, and a shared context makes atum roll back together with any
 * other participant.
 *
 * Exercises `@sekhmet/atum`'s `realm`, `signal`, `memo`, `effect`, `root`
 * and `batch`, and `@sekhmet/seshat`'s `transactionContext` and
 * `transact`.
 */

import {
	batch,
	effect,
	memo,
	type Realm,
	realm,
	root,
	type SignalReader,
	signal,
} from "@sekhmet/atum";
import { Err, Ok } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import {
	type TransactionContext,
	transact,
	transactionContext,
} from "@sekhmet/seshat";
import { assertEquals } from "@std/assert";

/** Where the first of the two summed signals starts. */
const A_START = 1;

/** Where the second of the two summed signals starts. */
const B_START = 2;

/** A realm joined to a fresh context, and the context. */
function transactionalWorld(): {
	readonly world: Realm;
	readonly context: TransactionContext;
} {
	const context = transactionContext();
	return {
		world: realm({ panics: definePanicRuntime(), transactions: context }),
		context,
	};
}

/** Records the sum of `a` and `b` each time it changes, from an effect. */
function watchSum({
	world,
	a,
	b,
}: {
	readonly world: Realm;
	readonly a: SignalReader<number>;
	readonly b: SignalReader<number>;
}): number[] {
	const runs: number[] = [];
	root({
		realm: world,
		run: () => {
			effect({ realm: world, run: () => void runs.push(a.get() + b.get()) });
		},
	});
	return runs;
}

Deno.test("an aborted transaction leaves no trace and runs no effect", () => {
	/** The most the two signals may add up to. */
	const LIMIT = 25;

	/** Why the transaction aborts. */
	const TOO_BIG = "too big";

	// Given: two signals, and an effect recording their sum
	const { world, context } = transactionalWorld();
	const a = signal({ realm: world, initial: A_START });
	const b = signal({ realm: world, initial: B_START });
	const runs = watchSum({ world, a: a.reader, b: b.reader });

	// When: a transaction writes both, sees their sum is too big, and aborts
	const seen: number[] = [];
	const out = transact({
		context,
		run: () => {
			a.writer.set(10);
			b.writer.set(20);
			const sum = a.reader.get() + b.reader.get();
			seen.push(sum);
			return sum > LIMIT ? Err(TOO_BIG) : Ok(undefined);
		},
	});

	// Then: the body saw the tentative values; afterwards both are back, and the effect never ran for them
	assertEquals(out, Err(TOO_BIG), "the transaction should return its Err");

	assertEquals(seen, [30], "reads inside should see the tentative writes");

	assertEquals(
		[a.reader.peek(), b.reader.peek()],
		[A_START, B_START],
		"both signals should hold their old values",
	);

	assertEquals(
		runs,
		[A_START + B_START],
		"the effect should not run for an aborted change",
	);
});

Deno.test("a savepoint that aborts undoes only its own write, and the outer commit flushes once", () => {
	/** Why the savepoint aborts. */
	const NOPE = "nope";

	// Given: two signals, and an effect recording their sum
	const { world, context } = transactionalWorld();
	const a = signal({ realm: world, initial: A_START });
	const b = signal({ realm: world, initial: B_START });
	const runs = watchSum({ world, a: a.reader, b: b.reader });

	// When: the outer writes `a`, a savepoint writes `b` and aborts, and the outer commits
	const inner: unknown[] = [];
	transact({
		context,
		run: () => {
			a.writer.set(5);
			const out = transact({
				context,
				run: () => {
					b.writer.set(99);
					return Err(NOPE);
				},
			});
			inner.push(out.isErr(), b.reader.get());
			return Ok(undefined);
		},
	});

	// Then: `b` was back inside the outer, and one flush saw only the outer's write
	assertEquals(
		inner,
		[true, B_START],
		"the aborted savepoint should put `b` back for the outer body",
	);

	assertEquals(
		runs,
		[A_START + B_START, 5 + B_START],
		"one flush should see a = 5 and b back at its start",
	);
});

Deno.test("a memo recomputed in an aborted transaction never serves the aborted value, even when a version is reused", () => {
	/** The value the aborted transaction wrote. */
	const ABORTED_WIDTH = 2;

	/** The value written after the rollback, reusing the aborted write's version. */
	const LATER_WIDTH = 3;

	// Given: a lazy memo nothing tracks, read once
	const { world, context } = transactionalWorld();
	const width = signal({ realm: world, initial: 1 });
	const area = memo({ realm: world, compute: () => width.reader.get() ** 2 });
	area.get();

	// When: a transaction writes the signal, reads the memo, and aborts
	const inside = transact({
		context,
		run: () => {
			width.writer.set(ABORTED_WIDTH);
			return Err(area.get());
		},
	});
	const afterRollback = area.get();

	// And: a later write ticks the signal to the version the aborted write had
	width.writer.set(LATER_WIDTH);

	// Then: the memo served the old value, then the new one, never the aborted one twice
	assertEquals(
		inside,
		Err(ABORTED_WIDTH ** 2),
		"inside, the memo should see the tentative write",
	);

	assertEquals(afterRollback, 1, "after the rollback the memo should read 1");

	assertEquals(
		area.get(),
		LATER_WIDTH ** 2,
		"a reused version should not serve the aborted value",
	);
});

Deno.test("a batch is a savepoint inside a transaction: its throw undoes only its own writes", () => {
	// Given: two signals, and an effect recording their sum
	const { world, context } = transactionalWorld();
	const a = signal({ realm: world, initial: A_START });
	const b = signal({ realm: world, initial: B_START });
	const runs = watchSum({ world, a: a.reader, b: b.reader });

	// When: the outer writes `a`, a batch writes `b` and throws, and the outer catches it and commits
	transact({
		context,
		run: () => {
			a.writer.set(5);
			try {
				batch({
					realm: world,
					run: () => {
						b.writer.set(99);
						throw new Error("bail");
					},
				});
			} catch {
				// The batch's writes are already undone
			}
			return Ok(undefined);
		},
	});

	// Then: one flush saw the outer's write and not the batch's
	assertEquals(
		runs,
		[A_START + B_START, 5 + B_START],
		"the batch's throw should undo only `b`",
	);
});

Deno.test("an atum write and a plain participant on one context abort together", () => {
	/** The key the plain participant's map writes. */
	const KEY = "greeting";

	// Given: a realm and a map with an undo log, sharing one context
	const { world, context } = transactionalWorld();
	const count = signal({ realm: world, initial: 0 });
	const map = new Map<string, string>();
	const heard: string[] = [];

	// When: one transaction writes both, then aborts
	transact({
		context,
		run: (tx) => {
			count.writer.set(1);
			map.set(KEY, "hello");
			tx.onRollback(() => map.delete(KEY));
			tx.onCommit(() => heard.push("committed"));
			return Err("abort");
		},
	});

	// Then: both are back, and nobody heard a commit
	assertEquals(count.reader.peek(), 0, "the signal should be rolled back");

	assertEquals(map.has(KEY), false, "the map should be rolled back");

	assertEquals(heard, [], "no commit hook should run");
});

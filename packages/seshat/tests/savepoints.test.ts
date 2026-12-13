/**
 * Savepoints and keyed participants: a transaction opened inside another is
 * a savepoint whose rollback undoes only its own writes, and a keyed
 * participant takes one snapshot per level however many writes it sees.
 * Exercises `@sekhmet/seshat`.
 */

import { Err, Ok } from "@sekhmet/enum/result";
import {
	current,
	type Participant,
	type TransactionContext,
	transact,
	transactionContext,
} from "@sekhmet/seshat";
import { assertEquals } from "@std/assert";

/** A cell holding one value, which notifies its listeners on each change. */
interface Cell<T> {
	/** The value now, tentative writes included. */
	readonly get: () => T;
	/** Replaces the value. */
	readonly set: (value: T) => void;
	/** How many snapshots transactions have taken of it. */
	readonly snapshots: () => number;
}

/**
 * A cell that enlists itself, keyed by its own identity, with the innermost
 * open transaction on `context` before each write: the snapshot style of
 * participant. Its participant restores the snapshot on rollback and
 * notifies `heard` once on commit. With no transaction open, a write
 * notifies at once.
 */
function snapshotCell<T>({
	context,
	initial,
	heard,
}: {
	readonly context: TransactionContext;
	readonly initial: T;
	readonly heard: T[];
}): Cell<T> {
	let value = initial;
	let snapshots = 0;
	const cell: Cell<T> = {
		get: () => value,
		set: (next) => {
			const open = current(context);
			if (open.isNone()) {
				value = next;
				heard.push(value);
				return;
			}
			open.inspect((tx) => {
				tx.enlist({
					key: cell,
					participant: (): Participant => {
						snapshots += 1;
						const before = value;
						return {
							rollback: () => {
								value = before;
							},
							commit: () => void heard.push(value),
						};
					},
				});
			});
			value = next;
		},
		snapshots: () => snapshots,
	};
	return cell;
}

Deno.test("an inner abort with an outer commit keeps only the outer's writes", () => {
	// Given: two cells on one context, with a log of what each announced
	const context = transactionContext();
	const heardA: number[] = [];
	const heardB: number[] = [];
	const a = snapshotCell({ context, initial: 1, heard: heardA });
	const b = snapshotCell({ context, initial: 2, heard: heardB });

	// When: a transaction writes a, then a savepoint writes b and aborts
	const inner: unknown[] = [];
	const outer = transact({
		context,
		run: () => {
			a.set(5);
			inner.push(
				transact({
					context,
					run: () => {
						b.set(99);
						return Err("nope");
					},
				}),
			);

			// Then: inside the outer body, b is already back
			assertEquals(b.get(), 2, "the savepoint's write should be undone");

			return Ok(a.get() + b.get());
		},
	});

	// Then: the savepoint's Err came back to the body, and the outer committed
	assertEquals(inner, [Err("nope")], "the body should see the savepoint's Err");

	assertEquals(outer, Ok(7), "the outer transaction should commit");

	// Then: a kept its write and announced it once; b was never announced
	assertEquals([a.get(), b.get()], [5, 2], "only a should have changed");

	assertEquals(heardA, [5], "a should announce once, on commit");

	assertEquals(heardB, [], "b should never announce");
});

Deno.test("an outer abort undoes a committed savepoint", () => {
	// Given: a cell on a context
	const context = transactionContext();
	const heard: string[] = [];
	const cell = snapshotCell({ context, initial: "draft", heard });

	// When: a savepoint commits a write, then the transaction around it aborts
	const result = transact({
		context,
		run: () => {
			const saved = transact({
				context,
				run: () => {
					cell.set("published");
					return Ok("saved");
				},
			});

			assertEquals(saved, Ok("saved"), "the savepoint should commit");

			return Err("reviewer said no");
		},
	});

	// Then: the savepoint's write was undone too, and nobody heard of it
	assertEquals(result, Err("reviewer said no"), "the outer should abort");

	assertEquals(cell.get(), "draft", "the savepoint's commit was provisional");

	assertEquals(heard, [], "nothing should be announced");
});

Deno.test("a keyed participant takes one snapshot for many writes", () => {
	/** How many writes the body makes. */
	const WRITES = 1000;

	// Given: a cell on a context
	const context = transactionContext();
	const heard: number[] = [];
	const counter = snapshotCell({ context, initial: 0, heard });

	// When: a transaction writes it a thousand times, then aborts
	transact({
		context,
		run: () => {
			for (let write = 1; write <= WRITES; write++) {
				counter.set(write);
			}
			return Err("abandoned");
		},
	});

	// Then: one snapshot was enough to put it back
	assertEquals(counter.snapshots(), 1, "the factory should run once per level");

	assertEquals(counter.get(), 0, "the one snapshot should restore it");
});

Deno.test("a savepoint takes its own snapshot, and the parent's wins on commit", () => {
	// Given: a cell on a context
	const context = transactionContext();
	const heard: number[] = [];
	const cell = snapshotCell({ context, initial: 0, heard });

	// When: the outer writes, a savepoint writes and commits, the outer writes again
	transact({
		context,
		run: () => {
			cell.set(1);
			transact({
				context,
				run: () => {
					cell.set(2);
					return Ok(undefined);
				},
			});
			cell.set(3);
			return Ok(undefined);
		},
	});

	// Then: each level snapshotted once, and only one commit hook ran
	assertEquals(cell.snapshots(), 2, "each level should take its own snapshot");

	assertEquals(heard, [3], "the parent's participant should announce, once");
});

Deno.test("commit hooks run once each, in registration order across savepoints", () => {
	// Given: a context and a log of announcements
	const context = transactionContext();
	const heard: string[] = [];

	// When: hooks are registered before, inside and after a committed savepoint,
	// and inside an aborted one
	transact({
		context,
		run: (tx) => {
			tx.onCommit(() => void heard.push("before"));
			transact({
				context,
				run: (savepoint) => {
					savepoint.onCommit(() => void heard.push("inside"));
					return Ok(undefined);
				},
			});
			transact({
				context,
				run: (aborted) => {
					aborted.onCommit(() => void heard.push("aborted"));
					return Err("dropped");
				},
			});
			tx.onCommit(() => void heard.push("after"));
			return Ok(undefined);
		},
	});

	// Then: the committed hooks ran once each, in the order they were registered
	assertEquals(
		heard,
		["before", "inside", "after"],
		"unkeyed hooks should append, and the aborted savepoint's be dropped",
	);
});

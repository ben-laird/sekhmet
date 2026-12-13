/**
 * A store in a transaction. Its updates join the realm's
 * `@sekhmet/seshat` context like any write: inside a transaction they are
 * tentative, and a rollback puts back the snapshot, the views and the
 * memos that read them exactly, running no effect. A savepoint that
 * aborts undoes only its own updates; a batch of store updates and signal
 * writes flushes once; and an update made while a rollback runs panics.
 *
 * Exercises `@sekhmet/atum`'s `store`, `signal`, `memo`, `effect`, `root`
 * and `batch`, and `@sekhmet/seshat`'s `transactionContext`, `transact`,
 * `current` and `rollbackFailedInfo`.
 */

import {
	batch,
	effect,
	memo,
	type Realm,
	realm,
	root,
	type StorePair,
	signal,
	store,
} from "@sekhmet/atum";
import { Err, Ok } from "@sekhmet/enum/result";
import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import {
	current,
	rollbackFailedInfo,
	type TransactionContext,
	transact,
	transactionContext,
} from "@sekhmet/seshat";
import { assert, assertEquals } from "@std/assert";

/** The cart every scenario starts with. */
interface Cart {
	readonly items: readonly { readonly name: string; readonly qty: number }[];
	readonly code: string;
}

/** The first value of every scenario's cart. */
const START: Cart = {
	items: [
		{ name: "book", qty: 1 },
		{ name: "pen", qty: 2 },
	],
	code: "",
};

/** Why an aborted transaction gave up. */
const ABANDONED = "abandoned";

/** A realm on a fresh context, its cart, and an effect's view of the count. */
function cartWorld(): {
	readonly world: Realm;
	readonly context: TransactionContext;
	readonly cart: StorePair<Cart>;
	readonly counts: number[];
} {
	const context = transactionContext();
	const world = realm({ panics: definePanicRuntime(), transactions: context });
	const cart = store<Cart>({ realm: world, initial: START });
	const count = memo({
		realm: world,
		compute: () => {
			return cart.reader.get().items.reduce((sum, item) => sum + item.qty, 0);
		},
	});
	const counts: number[] = [];
	root({
		realm: world,
		run: () => {
			effect({ realm: world, run: () => void counts.push(count.get()) });
		},
	});
	return { world, context, cart, counts };
}

/** What `work` threw, or `undefined`. */
function thrownBy(work: () => unknown): unknown {
	try {
		work();
	} catch (thrown: unknown) {
		return thrown;
	}
	return undefined;
}

Deno.test("an aborted transaction puts back the snapshot, the views and the memos", () => {
	// Given: a cart, an effect counting its items, and the snapshot and a row's view
	const { context, cart, counts } = cartWorld();
	const before = cart.reader.peek();
	const book = cart.reader.get().items[0];
	const seen: number[] = [];

	// When: a transaction pushes a row and bumps the book, reads, then aborts
	const out = transact({
		context,
		run: () => {
			cart.writer.update((draft) => {
				draft.items.push({ name: "mug", qty: 4 });
				const first = draft.items[0];
				if (first !== undefined) first.qty = 10;
			});
			seen.push(cart.reader.get().items.length, book?.qty ?? 0);
			return Err(ABANDONED);
		},
	});

	// Then: inside, reads saw the update; after, everything is as it was
	assertEquals(out, Err(ABANDONED), "the transaction should abort");

	assertEquals(seen, [3, 10], "reads inside should see the tentative update");

	assert(cart.reader.peek() === before, "the snapshot should be the old one");

	assert(cart.reader.get().items[0] === book, "the row's view should be kept");

	assertEquals(book?.qty, 1, "the row's view should read its old quantity");

	assertEquals(counts, [3], "no effect should run for an aborted update");

	cart.writer.update((draft) => {
		const pen = draft.items[1];
		if (pen !== undefined) pen.qty = 3;
	});

	assertEquals(counts, [3, 4], "a later update should still reach the effect");
});

Deno.test("a view first read inside an aborted transaction reads the old data after", () => {
	// Given: a cart no one has read through a view yet
	const context = transactionContext();
	const world = realm({ panics: definePanicRuntime(), transactions: context });
	const cart = store<Cart>({ realm: world, initial: START });
	const kept: { pen?: { readonly qty: number } | undefined } = {};

	// When: a transaction bumps the pen, takes its view, and aborts
	transact({
		context,
		run: () => {
			cart.writer.update((draft) => {
				const pen = draft.items[1];
				if (pen !== undefined) pen.qty = 20;
			});
			kept.pen = cart.reader.get().items[1];
			return Err(ABANDONED);
		},
	});

	// Then: the view taken inside is the pen's view, reading its old quantity
	assertEquals(kept.pen?.qty, 2, "the view should read the rolled-back data");

	assert(
		cart.reader.get().items[1] === kept.pen,
		"the view should still be the pen's view",
	);
});

Deno.test("a savepoint that aborts undoes only its own update", () => {
	/** The code the outer transaction sets. */
	const CODE = "TEN";

	// Given: a cart, and an effect counting its items
	const { context, cart, counts } = cartWorld();

	// When: the outer transaction sets a code, a savepoint pushes a row and
	// aborts, and the outer commits
	transact({
		context,
		run: () => {
			cart.writer.update((draft) => {
				draft.code = CODE;
			});
			transact({
				context,
				run: () => {
					cart.writer.update((draft) => {
						draft.items.push({ name: "mug", qty: 4 });
					});
					return Err(ABANDONED);
				},
			});
			return Ok(undefined);
		},
	});

	// Then: the code stayed, the row didn't, and the count's effect never ran
	assertEquals(
		cart.reader.peek(),
		{ ...START, code: CODE },
		"only the outer update should stay",
	);

	assertEquals(
		counts,
		[3],
		"the count never changed, so its effect never reran",
	);
});

Deno.test("a batch of store updates and signal writes flushes once", () => {
	// Given: a cart and a signal, and an effect reading both
	const world = realm({ panics: definePanicRuntime() });
	const cart = store<Cart>({ realm: world, initial: START });
	const user = signal({ realm: world, initial: "Ada" });
	const lines: string[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					lines.push(`${user.reader.get()}: ${cart.reader.get().items.length}`);
				},
			});
		},
	});

	// When: one batch updates the cart twice and writes the signal
	batch({
		realm: world,
		run: () => {
			cart.writer.update((draft) => {
				draft.items.push({ name: "mug", qty: 4 });
			});
			user.writer.set("Grace");
			cart.writer.update((draft) => {
				draft.items.push({ name: "lamp", qty: 1 });
			});
		},
	});

	// Then: the effect ran once more, seeing everything
	assertEquals(lines, ["Ada: 2", "Grace: 4"], "the batch should flush once");
});

Deno.test("an update made while a rollback runs panics with WriteDuringRollback", () => {
	// Given: a cart, and a transaction whose undo entry updates the cart
	const { context, cart } = cartWorld();

	// When: the transaction aborts, running the undo entry
	const thrown = thrownBy(() => {
		return transact({
			context,
			run: (tx) => {
				tx.onRollback(() => {
					cart.writer.update((draft) => {
						draft.code = "late";
					});
				});
				return Err(ABANDONED);
			},
		});
	});

	// Then: the rollback failed with WriteDuringRollback, and the cart is unchanged
	const [failure] = rollbackFailedInfo(thrown).expect(
		"the rollback should fail",
	).failures;

	assertEquals(
		failure instanceof Panic ? readIssue(failure.cause)?.code() : undefined,
		"seshat/WriteDuringRollback",
		"an update during a rollback should panic",
	);

	assertEquals(
		cart.reader.peek(),
		START,
		"the refused update should change nothing",
	);

	assert(current(context).isNone(), "the transaction should be gone");
});

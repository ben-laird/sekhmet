/**
 * atum as a seshat participant, seen through nun's observer counts: a
 * subscription a tentative recompute opens closes when the transaction
 * rolls back, one it stops reading stays open until the commit, an effect
 * made inside an aborted transaction is disposed, an effect disposed
 * inside one lets go of its edges once the transaction settles, and a
 * deferred flush that arrives inside a transaction waits for its commit.
 */

import { Err, Ok } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { current, transact, transactionContext } from "@sekhmet/seshat";
import { assert, assertEquals } from "@std/assert";
import type { Cell } from "./cell.ts";
import { effect } from "./effect.ts";
import { peek, read, write } from "./graph.ts";
import { memoCell } from "./memo.ts";
import { type Realm, type RealmState, realm, stateOf } from "./realm.ts";
import { root } from "./scope.ts";
import { signalCell } from "./signal.ts";

/** Why the aborting bodies here roll back. */
const ABORTED = "aborted";

/** A realm sharing a fresh context, and the state its cells are built in. */
function world(
	options: { readonly scheduleFlush?: (flush: () => void) => void } = {},
): {
	readonly world: Realm;
	readonly state: RealmState;
	readonly context: ReturnType<typeof transactionContext>;
} {
	const context = transactionContext();
	const made = realm({
		panics: definePanicRuntime(),
		transactions: context,
		...options,
	});
	return { world: made, state: stateOf(made), context };
}

/** How many computations hold an edge to `cell` now. */
function observers(cell: Cell): number {
	return cell.marks.receiver.meta.audience().observers();
}

/**
 * An effect watching a memo that reads `left` while `useLeft` holds, else
 * `right`: the memo's edges switch when `useLeft` does.
 */
function switchingMemo(state: RealmState): {
	readonly useLeft: ReturnType<typeof signalCell<boolean>>;
	readonly left: ReturnType<typeof signalCell<number>>;
	readonly right: ReturnType<typeof signalCell<number>>;
	readonly picked: ReturnType<typeof memoCell<number>>;
} {
	const useLeft = signalCell({ state, initial: true, equals: Object.is });
	const left = signalCell({ state, initial: 0, equals: Object.is });
	const right = signalCell({ state, initial: 0, equals: Object.is });
	const picked = memoCell<number>({
		state,
		compute: () => (read(useLeft) ? read(left) : read(right)),
		equals: Object.is,
	});
	return { useLeft, left, right, picked };
}

Deno.test("a rollback closes the edges a tentative recompute opened, and keeps the ones it dropped", () => {
	// Given: an effect watching a memo that reads `left`
	const { world: w, state, context } = world();
	const { useLeft, left, right, picked } = switchingMemo(state);
	const { lifetime } = root({
		realm: w,
		run: () => effect({ realm: w, run: () => void read(picked) }),
	});

	// When: a transaction switches the memo to `right`, reads it, and aborts
	const during: number[] = [];
	const out = transact({
		context,
		run: () => {
			write({ cell: useLeft, value: false });
			peek(picked);
			during.push(observers(left), observers(right));
			return Err(ABORTED);
		},
	});

	// Then: inside, `left`'s edge waited for a commit; after, `right`'s closed and `left`'s is still open
	assert(out.isErr(), "the transaction should abort");

	assertEquals(
		during,
		[1, 1],
		"inside, the dropped edge should stay open beside the new one",
	);

	assertEquals(
		[observers(left), observers(right)],
		[1, 0],
		"the rollback should close the new edge and keep the dropped one",
	);

	// When: `left` changes after the abort
	write({ cell: left, value: 1 });

	// Then: the memo still hears it, through the edge the rollback kept
	assertEquals(peek(picked), 1, "the memo should read `left` again");

	lifetime.end();
});

Deno.test("a commit closes the edges a recompute in it stopped reading", () => {
	// Given: an effect watching a memo that reads `left`
	const { world: w, state, context } = world();
	const { useLeft, left, right, picked } = switchingMemo(state);
	const { lifetime } = root({
		realm: w,
		run: () => effect({ realm: w, run: () => void read(picked) }),
	});

	// When: a transaction switches the memo to `right`, reads it, and commits
	transact({
		context,
		run: () => {
			write({ cell: useLeft, value: false });
			peek(picked);
			return Ok(undefined);
		},
	});

	// Then: `left`'s edge closed at the commit, and `right` has one
	assertEquals(
		[observers(left), observers(right)],
		[0, 1],
		"the commit should close the dropped edge and keep the new one",
	);

	lifetime.end();
});

Deno.test("an effect made inside an aborted transaction is disposed, with no edges left", () => {
	// Given: a signal, and a root to own an effect
	const { world: w, state, context } = world();
	const s = signalCell({ state, initial: 0, equals: Object.is });
	const runs: number[] = [];
	let ended = false;

	// When: a transaction makes an effect reading the signal, then aborts
	const { lifetime } = root({
		realm: w,
		run: () => {
			transact({
				context,
				run: () => {
					const made = effect({ realm: w, run: () => void runs.push(read(s)) });
					made.ended.whenDispatched(() => {
						ended = true;
					});
					return Err(ABORTED);
				},
			});
		},
	});
	write({ cell: s, value: 1 });

	// Then: it ran once when made, then was disposed and let go of the signal
	assertEquals(runs, [0], "the effect should run once, when made");

	assert(ended, "the rollback should dispose the effect");

	assertEquals(observers(s), 0, "the disposed effect should hold no edge");

	lifetime.end();
});

Deno.test("an effect disposed inside a transaction lets go of its edges once it settles", () => {
	// Given: an effect reading a signal, in a root ended inside a transaction
	const { world: w, state, context } = world();
	const s = signalCell({ state, initial: 0, equals: Object.is });
	const { lifetime } = root({
		realm: w,
		run: () => effect({ realm: w, run: () => void read(s) }),
	});

	// When: the root ends inside a transaction that then aborts
	const during: number[] = [];
	transact({
		context,
		run: () => {
			lifetime.end();
			during.push(observers(s));
			return Err(ABORTED);
		},
	});

	// Then: the edge outlived the effect until the transaction settled, then closed
	assertEquals(during, [1], "the edge should stay open inside the transaction");

	assertEquals(observers(s), 0, "the edge should close once it settles");
});

Deno.test("an effect disposed inside a savepoint that rolls back lets go of its edges when the outer commits", () => {
	// Given: an effect behind a memo, in a root ended inside a savepoint
	const { world: w, state, context } = world();
	const s = signalCell({ state, initial: 0, equals: Object.is });
	const doubled = memoCell<number>({
		state,
		compute: () => read(s) * 2,
		equals: Object.is,
	});
	const { lifetime } = root({
		realm: w,
		run: () => effect({ realm: w, run: () => void read(doubled) }),
	});

	// When: the savepoint writes, ends the root, and aborts; the outer touches no cell and commits
	transact({
		context,
		run: () => {
			transact({
				context,
				run: () => {
					write({ cell: s, value: 1 });
					lifetime.end();
					return Err(ABORTED);
				},
			});
			return Ok(undefined);
		},
	});

	// Then: the memo and the signal hold no edge, and the memo detached
	assertEquals(
		[observers(doubled), observers(s)],
		[0, 0],
		"the disposed effect's edges should close once the outer settles",
	);

	assertEquals(
		doubled.computation.attached,
		false,
		"the unobserved memo should detach",
	);
});

Deno.test("an effect's first run outside a transaction opens none, and its writes flush once when it returns", () => {
	// Given: two signals, and an effect watching both
	const { world: w, state, context } = world();
	const a = signalCell({ state, initial: 0, equals: Object.is });
	const b = signalCell({ state, initial: 0, equals: Object.is });
	const sums: number[] = [];
	root({
		realm: w,
		run: () => {
			effect({ realm: w, run: () => void sums.push(read(a) + read(b)) });
		},
	});

	// When: another effect's first run writes both
	const open: boolean[] = [];
	root({
		realm: w,
		run: () => {
			effect({
				realm: w,
				run: () => {
					open.push(current(context).isSome());
					write({ cell: a, value: 1 });
					write({ cell: b, value: 2 });
				},
			});
		},
	});

	// Then: no transaction was open, and the watcher ran once for both writes
	assertEquals(open, [false], "the first run should open no transaction");

	assertEquals(
		sums,
		[0, 3],
		"the watcher should run once, after the first run",
	);
});

Deno.test("a deferred flush that arrives inside a transaction waits for its commit", () => {
	// Given: a realm whose flushes are held, and an effect reading a signal
	const held: (() => void)[] = [];
	const {
		world: w,
		state,
		context,
	} = world({
		scheduleFlush: (flush) => void held.push(flush),
	});
	const s = signalCell({ state, initial: 0, equals: Object.is });
	const runs: number[] = [];
	root({
		realm: w,
		run: () => effect({ realm: w, run: () => void runs.push(read(s)) }),
	});
	write({ cell: s, value: 1 });

	// When: the held flush arrives inside a transaction, which then commits
	const during: number[] = [];
	transact({
		context,
		run: () => {
			for (const flush of held.splice(0)) flush();
			during.push(...runs);
			return Ok(undefined);
		},
	});
	for (const flush of held.splice(0)) flush();

	// Then: the effect waited for the commit, then ran once
	assertEquals(during, [0], "the flush should wait inside the transaction");

	assertEquals(runs, [0, 1], "the commit should schedule the flush again");
});

Deno.test("a deferred flush postponed by a transaction that rolls back is scheduled again", () => {
	// Given: a realm whose flushes are held, and a committed write waiting for one
	const held: (() => void)[] = [];
	const {
		world: w,
		state,
		context,
	} = world({
		scheduleFlush: (flush) => void held.push(flush),
	});
	const s = signalCell({ state, initial: 0, equals: Object.is });
	const runs: number[] = [];
	root({
		realm: w,
		run: () => effect({ realm: w, run: () => void runs.push(read(s)) }),
	});
	write({ cell: s, value: 1 });

	// When: the held flush arrives inside a transaction that touches nothing and aborts
	transact({
		context,
		run: () => {
			for (const flush of held.splice(0)) flush();
			return Err(ABORTED);
		},
	});
	const rescheduled = held.length;
	for (const flush of held.splice(0)) flush();

	// Then: the rollback kept the committed work and scheduled a flush that ran it
	assertEquals(rescheduled, 1, "the rollback should schedule a flush again");

	assertEquals(runs, [0, 1], "the committed write's effect should run");
});

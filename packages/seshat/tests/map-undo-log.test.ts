/**
 * A transactional map: a `Map` that writes an undo-log entry beside each
 * change, so a transaction that ends in `Err` or a panic leaves no trace.
 * Exercises `@sekhmet/seshat`, with `@sekhmet/panic` as the boundary that
 * reports a panic once seshat has rolled back and let it through.
 */

import { Err, Ok } from "@sekhmet/enum/result";
import { definePanicRuntime, Panic, panic } from "@sekhmet/panic";
import {
	current,
	type TransactionContext,
	transact,
	transactionContext,
} from "@sekhmet/seshat";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";

/** A map whose writes join the open transaction on its context, if any. */
interface LedgerMap {
	/** Sets `key` to `value`. */
	readonly set: (entry: {
		readonly key: string;
		readonly value: number;
	}) => void;
	/** Removes `key`. */
	readonly remove: (key: string) => void;
	/** The entries now, oldest first. */
	readonly entries: () => [string, number][];
}

/**
 * A map that, beside each write, registers the inverse write with the
 * innermost open transaction on `context`: the undo-log style of
 * participant. With no transaction open, a write just happens.
 */
function ledgerMap({
	context,
	initial,
}: {
	readonly context: TransactionContext;
	readonly initial: readonly [string, number][];
}): LedgerMap {
	const map = new Map(initial);

	/** Registers the write that puts `key` back as it is now. */
	const rememberOld = (key: string): void => {
		const had = map.has(key);
		const old = map.get(key);
		current(context).inspect((tx) => {
			tx.onRollback(() => {
				if (had && old !== undefined) {
					map.set(key, old);
				} else {
					map.delete(key);
				}
			});
		});
	};

	return {
		set: ({ key, value }) => {
			rememberOld(key);
			map.set(key, value);
		},
		remove: (key) => {
			rememberOld(key);
			map.delete(key);
		},
		entries: () => [...map.entries()],
	};
}

Deno.test("an Err leaves no trace", () => {
	/** The balances before the transfer. */
	const OPENING: [string, number][] = [
		["alice", 50],
		["bob", 10],
	];

	/** More than alice has. */
	const AMOUNT = 80;

	// Given: a ledger of balances, whose writes join transactions on a context
	const context = transactionContext();
	const ledger = ledgerMap({ context, initial: OPENING });

	// When: a transfer debits alice, credits bob, adds a fee, and only then
	// finds alice overdrawn
	const transfer = transact({
		context,
		run: () => {
			ledger.set({ key: "alice", value: 50 - AMOUNT });
			ledger.set({ key: "bob", value: 10 + AMOUNT });
			ledger.set({ key: "fees", value: 1 });
			// Reads inside the transaction see its tentative writes
			const [, alice] = ledger.entries()[0] ?? [];
			return alice !== undefined && alice < 0 ? Err("overdrawn") : Ok(alice);
		},
	});

	// Then: transact hands back the Err
	assertEquals(transfer, Err("overdrawn"), "the transfer should fail");

	// Then: the ledger is exactly as it was: balances restored, the fee gone
	assertEquals(ledger.entries(), OPENING, "the ledger should be untouched");
});

Deno.test("an Ok keeps every write", () => {
	/** The balances before the transfer. */
	const OPENING: [string, number][] = [
		["alice", 50],
		["bob", 10],
	];

	// Given: a ledger of balances
	const context = transactionContext();
	const ledger = ledgerMap({ context, initial: OPENING });

	// When: a transfer alice can afford commits
	const transfer = transact({
		context,
		run: () => {
			ledger.set({ key: "alice", value: 30 });
			ledger.set({ key: "bob", value: 30 });
			return Ok("sent");
		},
	});

	// Then: the writes stay
	assertEquals(transfer, Ok("sent"), "the transfer should commit");

	assertEquals(
		ledger.entries(),
		[
			["alice", 30],
			["bob", 30],
		],
		"the committed writes should stay",
	);
});

Deno.test("a panic is rethrown after rollback, unreported by seshat", () => {
	/** The balances before the import. */
	const OPENING: [string, number][] = [["alice", 50]];

	// Given: a ledger, and a panic runtime that records what it reports
	const context = transactionContext();
	const ledger = ledgerMap({ context, initial: OPENING });
	const reported: unknown[] = [];
	const panics = definePanicRuntime();
	panics.setHook(({ payload }) => void reported.push(payload));

	// When: an import removes alice and adds carol, then panics on a bad row,
	// all inside the boundary at the program's edge
	let thrown: unknown;
	let entriesSeen: [string, number][] = [];
	const outcome = panics
		.catchUnwind(() => {
			try {
				return transact({
					context,
					run: () => {
						ledger.remove("alice");
						ledger.set({ key: "carol", value: 5 });
						return panic({ message: "row 3 is malformed", cause: null });
					},
				});
			} catch (caught: unknown) {
				// Seen on its way out: the rollback has already run
				thrown = caught;
				entriesSeen = ledger.entries();
				throw caught;
			}
		})
		.poll()
		.expectReady("the import is synchronous");
	// {}

	// Then: the panic came out of transact after the ledger was restored
	assert(thrown instanceof Panic, "transact should let the panic through");

	assertEquals(entriesSeen, OPENING, "the rollback should run before it");

	// Then: the boundary, not seshat, reported it, once
	assertEquals(reported, [thrown], "only the boundary should report it");

	assert(
		outcome.isPanickedAnd((payload) => payload === thrown),
		"the boundary should hold the very panic transact rethrew",
	);

	assertStrictEquals(
		outcome.unwrapPanicked(),
		thrown,
		"the payload should be untouched",
	);
});

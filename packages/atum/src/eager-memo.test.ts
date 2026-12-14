/**
 * `eagerMemo`: a memo kept warm. It computes at once, recomputes at each
 * flush after a change with nothing reading it, cuts off on an equal
 * value, stays attached while owned, and its owner's end turns it into a
 * lazy memo that holds no owner alive. It needs an owner, joins
 * transactions, and isolates a compute that throws at a flush.
 */

import { Err } from "@sekhmet/enum/result";
import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { transact } from "@sekhmet/seshat";
import { assertEquals, assertThrows } from "@std/assert";
import { type EagerMemoParts, eagerMemo, eagerMemoCell } from "./eager-memo.ts";
import { effect } from "./effect.ts";
import { memo } from "./memo.ts";
import { type Realm, realm, stateOf } from "./realm.ts";
import { root } from "./scope.ts";
import { type SignalPair, type SignalReader, signal } from "./signal.ts";

/** The value the source starts at. */
const START = 3;

/** The value the source changes to. */
const NEXT = 4;

/** A fresh realm whose panics are reported to nobody. */
function quietRealm(): Realm {
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	return realm({ panics });
}

/** An eager memo of `source`'s square, counting its computes in `calls.count`. */
function countedSquare({
	realm,
	source,
}: {
	readonly realm: Realm;
	readonly source: SignalPair<number>;
}): {
	readonly square: SignalReader<number>;
	readonly calls: { count: number };
} {
	const calls = { count: 0 };
	const square = eagerMemo({
		realm,
		label: "square",
		compute: () => {
			calls.count++;
			return source.reader.get() ** 2;
		},
	});
	return { square, calls };
}

/** How many computations read a cell now. */
function listening(reader: SignalReader<unknown>): number {
	return reader.meta.node().listeners().length;
}

Deno.test("an eager memo computes at once, and at each change with no reader", () => {
	// Given: an eager memo, owned by a root, that nothing reads
	const world = quietRealm();
	const source = signal({ realm: world, initial: START });
	const { value: counted } = root({
		realm: world,
		run: () => countedSquare({ realm: world, source }),
	});
	const atCreation = counted.calls.count;

	// When: the source changes twice
	source.writer.set(NEXT);
	source.writer.set(START);

	// Then: it computed once at creation and once per change, and serves its cache
	assertEquals(atCreation, 1, "it should compute when it is made");

	assertEquals(counted.calls.count, 3, "it should recompute per change");

	assertEquals(counted.square.peek(), START ** 2, "a read should be warm");

	assertEquals(counted.calls.count, 3, "the read should not recompute");
});

Deno.test("an eager memo that recomputes an equal value runs no reader", () => {
	// Given: an eager parity memo and an effect reading it
	const world = quietRealm();
	const source = signal({ realm: world, initial: START });
	const runs: boolean[] = [];
	root({
		realm: world,
		run: () => {
			const odd = eagerMemo({
				realm: world,
				compute: () => source.reader.get() % 2 === 1,
			});
			effect({ realm: world, run: () => void runs.push(odd.get()) });
		},
	});

	// When: the source changes to another odd number
	source.writer.set(START + 2);

	// Then: the parity stayed, so the effect didn't run again
	assertEquals(runs, [true], "an equal recompute should stop the change");
});

Deno.test("an eager memo stays attached while owned, and detaches once its owner ends", () => {
	// Given: an eager memo read by an effect in another root
	const world = quietRealm();
	const source = signal({ realm: world, initial: START });
	const owner = root({
		realm: world,
		run: () => countedSquare({ realm: world, source }),
	});
	const { square, calls } = owner.value;
	const reader = root({
		realm: world,
		run: () => effect({ realm: world, run: () => void square.get() }),
	});

	// When: the reader goes, then the owner ends
	reader.lifetime.end();
	const afterReader = [listening(source.reader), listening(square)];
	owner.lifetime.end();
	const afterOwner = listening(source.reader);
	source.writer.set(NEXT);
	const computedAfter = calls.count;

	// Then: it listened until its owner ended, then became lazy, its cache kept
	assertEquals(afterReader, [1, 0], "it should keep listening with no reader");

	assertEquals(afterOwner, 0, "its owner's end should detach it");

	assertEquals(computedAfter, 1, "a disposed eager memo should not recompute");

	assertEquals(square.get(), NEXT ** 2, "a read should still be up to date");
});

Deno.test("an eager memo made with no owner panics with atum/Unowned", () => {
	// Given: a realm with no root
	const world = quietRealm();

	// When: an eager memo is made outside any owner
	const panic = assertThrows(
		() => eagerMemo({ realm: world, compute: () => START }),
		Panic,
		undefined,
		"an unowned eager memo should panic",
	);

	// Then: the panic carries atum/Unowned
	assertEquals(
		readIssue(panic.cause)?.code(),
		"atum/Unowned",
		"the panic should carry atum/Unowned",
	);
});

Deno.test("an eager memo made inside a memo's compute panics with atum/Unowned", () => {
	// Given: a lazy memo whose compute makes an eager memo, under a root
	const world = quietRealm();
	const outer = root({
		realm: world,
		run: () => {
			return memo({
				realm: world,
				compute: () => eagerMemo({ realm: world, compute: () => START }).get(),
			});
		},
	});

	// When: the lazy memo is read
	const panic = assertThrows(
		() => outer.value.get(),
		Panic,
		undefined,
		"a memo's compute should own nothing",
	);

	// Then: the panic carries atum/Unowned
	assertEquals(
		readIssue(panic.cause)?.code(),
		"atum/Unowned",
		"the panic should carry atum/Unowned",
	);
});

Deno.test("a rolled-back write leaves an eager memo uncomputed and its old value", () => {
	// Given: an eager memo under a root
	const world = quietRealm();
	const source = signal({ realm: world, initial: START });
	const { value: counted } = root({
		realm: world,
		run: () => countedSquare({ realm: world, source }),
	});

	// When: a transaction writes the source, reads the memo, and aborts
	const seen = transact({
		context: world.transactions(),
		run: () => {
			source.writer.set(NEXT);
			return Err(counted.square.get());
		},
	});
	source.writer.set(START + 2);

	// Then: the read inside saw the tentative value; after, the memo is as before, then follows
	assertEquals(seen.unwrapErr(), NEXT ** 2, "a read inside should see it");

	assertEquals(
		counted.calls.count,
		3,
		"one compute at creation, one read inside, one for the later write",
	);

	assertEquals(
		counted.square.peek(),
		(START + 2) ** 2,
		"after the rollback, a later write should still reach it",
	);
});

Deno.test("an eager memo made inside an aborted transaction is disposed", () => {
	// Given: a root's lifetime to own what an aborted transaction makes
	const world = quietRealm();
	const source = signal({ realm: world, initial: START });
	const made: SignalReader<number>[] = [];
	root({
		realm: world,
		run: () => {
			transact({
				context: world.transactions(),
				run: () => {
					made.push(countedSquare({ realm: world, source }).square);
					return Err("abort");
				},
			});
		},
	});

	// When: the transaction has rolled back
	const listeners = listening(source.reader);

	// Then: nothing listens to the source
	assertEquals(listeners, 0, "a rollback should dispose the eager memo");

	assertEquals(made.length, 1, "the eager memo was made inside");
});

Deno.test("an eager memo whose compute throws at a flush is reported once, and recovers", () => {
	// Given: an eager memo that throws on one value, with its reports counted
	const panics = definePanicRuntime();
	const reports: unknown[] = [];
	panics.setHook((report) => void reports.push(report));
	const world = realm({ panics });
	const source = signal({ realm: world, initial: START });
	const { value: guarded } = root({
		realm: world,
		run: () => {
			return eagerMemo({
				realm: world,
				compute: () => {
					const value = source.reader.get();
					if (value === NEXT) throw new Error("no fours");
					return value;
				},
			});
		},
	});

	// When: the source moves to the throwing value, then away
	source.writer.set(NEXT);
	const reportsAfterThrow = reports.length;
	source.writer.set(START + 2);

	// Then: the flush reported the throw once and went on; the memo recovered
	assertEquals(reportsAfterThrow, 1, "the throw should be reported once");

	assertEquals(guarded.peek(), START + 2, "it should recompute after");
});

Deno.test("a disposed eager memo lets go of the effect that owned it", () => {
	// Given: an eager memo made in an effect's run, which a generation signal replaces
	const world = quietRealm();
	const generation = signal({ realm: world, initial: 0 });
	const made: EagerMemoParts<number>[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					generation.reader.get();
					made.push(
						eagerMemoCell({
							state: stateOf(world),
							compute: () => START,
							equals: Object.is,
						}),
					);
				},
			});
		},
	});
	const whileOwned = made[0]?.work.owner !== undefined;

	// When: the owner reruns, disposing the first memo
	generation.writer.set(1);

	// Then: the first memo no longer holds its owner's work; the new one does
	assertEquals(whileOwned, true, "an owned eager memo should know its owner");

	assertEquals(
		made.map((parts) => parts.work.owner !== undefined),
		[false, true],
		"disposal should clear the owner, so a kept reader holds no dead owner alive",
	);
});

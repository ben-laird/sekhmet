/**
 * A memo whose compute throws caches the panic, an `Outcome`'s `Panicked`,
 * as it caches a value. The realm's boundary reports it once, when the
 * compute throws; every reader after that meets the very same `Panic`
 * without recomputing it, and nothing reports it again. An effect that
 * meets it ends `Panicked` while its siblings run, and a source's change
 * makes the memo compute again, so it recovers. Lazy memos, eager memos,
 * transactions and stores all keep the panic as they keep a value.
 *
 * Exercises `@sekhmet/atum`'s `realm`, `signal`, `memo`, `eagerMemo`,
 * `effect`, `root` and `store`, `@sekhmet/panic`'s runtime and its hook,
 * and `@sekhmet/seshat`'s `transact`.
 */

import {
	batch,
	type Effect,
	eagerMemo,
	effect,
	memo,
	type Realm,
	realm,
	root,
	type SignalReader,
	signal,
	store,
} from "@sekhmet/atum";
import { Err } from "@sekhmet/enum/result";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { transact } from "@sekhmet/seshat";
import { assert, assertEquals } from "@std/assert";

/** The divisor the ratio starts with. */
const DIVISOR = 4;

/** What the ratio divides. */
const DIVIDEND = 100;

/** A realm whose panic hook counts its reports, and the reports. */
function countedWorld(): {
	readonly world: Realm;
	readonly reports: unknown[];
} {
	const panics = definePanicRuntime();
	const reports: unknown[] = [];
	panics.setHook(({ payload }) => void reports.push(payload));
	return { world: realm({ panics }), reports };
}

/** A memo of `DIVIDEND / divisor` that throws on zero, counting its computes. */
function countedRatio({
	world,
	divisor,
}: {
	readonly world: Realm;
	readonly divisor: SignalReader<number>;
}): {
	readonly ratio: SignalReader<number>;
	readonly calls: { count: number };
} {
	const calls = { count: 0 };
	const ratio = memo({
		realm: world,
		label: "ratio",
		compute: () => {
			calls.count++;
			const by = divisor.get();
			if (by === 0) throw new RangeError("division by zero");
			return DIVIDEND / by;
		},
	});
	return { ratio, calls };
}

/** What reading `reader` throws, or `undefined` when it returns. */
function thrownBy(reader: SignalReader<unknown>): unknown {
	try {
		reader.get();
		return undefined;
	} catch (thrown: unknown) {
		return thrown;
	}
}

/** The payload an effect ended `Panicked` with, or `undefined`. */
function panicOf(watcher: Effect): unknown {
	return watcher.ended
		.poll()
		.expectReady("the effect should have ended")
		.expectPanicked("the effect should have ended Panicked");
}

Deno.test("a diamond of readers meets one panic, computed once and reported once", () => {
	// Given: a ratio read by two memos an effect joins, by an effect, by an eager memo, and a sibling
	const { world, reports } = countedWorld();
	const divisor = signal({ realm: world, initial: DIVISOR });
	const { ratio, calls } = countedRatio({ world, divisor: divisor.reader });
	const half = memo({ realm: world, compute: () => ratio.get() / 2 });
	const double = memo({ realm: world, compute: () => ratio.get() * 2 });
	const divisors: number[] = [];
	const { value: watchers } = root({
		realm: world,
		run: () => {
			const joined = effect({
				realm: world,
				run: () => void (half.get() + double.get()),
			});
			const direct = effect({ realm: world, run: () => void ratio.get() });
			eagerMemo({ realm: world, compute: () => ratio.get() + 1 });
			effect({
				realm: world,
				run: () => void divisors.push(divisor.reader.get()),
			});
			return { joined, direct };
		},
	});
	const before = calls.count;

	// When: the divisor becomes zero
	divisor.writer.set(0);

	// Then: the ratio computed once, the panic was reported once, and both effects ended with it
	assertEquals(calls.count - before, 1, "the ratio should compute once");

	assertEquals(reports.length, 1, "the panic should be reported once");

	const [reported] = reports;

	assert(
		reported instanceof Panic && reported.cause instanceof RangeError,
		"the panic should hold the compute's throw as its cause",
	);

	assertEquals(
		[panicOf(watchers.joined), panicOf(watchers.direct)],
		[reported, reported],
		"every reader should meet the very same panic",
	);

	assertEquals(divisors, [DIVISOR, 0], "the sibling should keep running");
});

Deno.test("an effect validating a throwing memo computes it once, not once more in its read", () => {
	// Given: an effect reading the ratio, which validates it before it reruns
	const { world, reports } = countedWorld();
	const divisor = signal({ realm: world, initial: DIVISOR });
	const { ratio, calls } = countedRatio({ world, divisor: divisor.reader });
	const { value: watcher } = root({
		realm: world,
		run: () => effect({ realm: world, run: () => void ratio.get() }),
	});

	// When: the divisor becomes zero
	divisor.writer.set(0);

	// Then: the validation computed it, and the effect's read met the cached panic
	assertEquals(calls.count, 2, "the throwing compute should run once");

	assertEquals(
		panicOf(watcher),
		reports[0],
		"the effect should end with the panic reported once",
	);
});

Deno.test("a memo recovers from a panic, and a reader that caught it hears the recovery", () => {
	// Given: an effect that shows the ratio, or "error" when it panics
	const { world, reports } = countedWorld();
	const divisor = signal({ realm: world, initial: DIVISOR });
	const { ratio, calls } = countedRatio({ world, divisor: divisor.reader });
	const shown: string[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					try {
						shown.push(String(ratio.get()));
					} catch {
						shown.push("error");
					}
				},
			});
		},
	});

	// When: the divisor becomes zero, then its old value again
	divisor.writer.set(0);
	divisor.writer.set(DIVISOR);

	// Then: the effect saw the value, the panic, then the same value again
	const value = String(DIVIDEND / DIVISOR);

	assertEquals(
		shown,
		[value, "error", value],
		"a value after a panic should tick the version, even one equal to the value before",
	);

	assertEquals(calls.count, 3, "the ratio should compute once per change");

	assertEquals(reports.length, 1, "the panic should be reported once");
});

Deno.test("a detached memo keeps its panic until a source changes, never a stale one", () => {
	// Given: a ratio nothing observes, read once
	const { world, reports } = countedWorld();
	const divisor = signal({ realm: world, initial: DIVISOR });
	const { ratio, calls } = countedRatio({ world, divisor: divisor.reader });
	ratio.get();

	// When: the divisor becomes zero and it is read twice, then fixed, then zero again
	divisor.writer.set(0);
	const first = thrownBy(ratio);
	const second = thrownBy(ratio);
	const computedWhileZero = calls.count;
	divisor.writer.set(DIVISOR);
	const recovered = ratio.get();
	divisor.writer.set(0);
	const third = thrownBy(ratio);

	// Then: both reads met one panic, computed once; it recovered, then panicked anew
	assert(first instanceof Panic, "a read should throw the cached panic");

	assert(first === second, "the second read should meet the same panic");

	assertEquals(computedWhileZero, 2, "the second read should not recompute");

	assertEquals(recovered, DIVIDEND / DIVISOR, "a change should recompute it");

	assert(
		third instanceof Panic && third !== first,
		"a new throw is a new panic",
	);

	assertEquals(reports, [first, third], "each panic should be reported once");
});

Deno.test("an eager memo's panic at a flush is cached for every reader", () => {
	// Given: an eager ratio, and an effect reading it
	const { world, reports } = countedWorld();
	const divisor = signal({ realm: world, initial: DIVISOR });
	let computes = 0;
	const { value: kept } = root({
		realm: world,
		run: () => {
			const ratio = eagerMemo({
				realm: world,
				compute: () => {
					computes++;
					const by = divisor.reader.get();
					if (by === 0) throw new RangeError("division by zero");
					return DIVIDEND / by;
				},
			});
			const watcher = effect({ realm: world, run: () => void ratio.get() });
			return { ratio, watcher };
		},
	});

	// When: the divisor becomes zero, and the memo is read after the flush
	divisor.writer.set(0);
	const read = thrownBy(kept.ratio);
	const computedAtZero = computes;
	divisor.writer.set(DIVISOR);

	// Then: one compute, one report, one panic for every reader; then it recovered
	assertEquals(
		computedAtZero,
		2,
		"the flush and the reads should share one compute",
	);

	assertEquals(reports.length, 1, "the panic should be reported once");

	assertEquals(
		[read, panicOf(kept.watcher)],
		[reports[0], reports[0]],
		"the effect and a later read should meet the reported panic",
	);

	assertEquals(kept.ratio.peek(), DIVIDEND / DIVISOR, "it should recover");
});

Deno.test("a rollback puts back a memo's cached value, over a panic in the transaction", () => {
	// Given: a ratio, cached
	const { world } = countedWorld();
	const divisor = signal({ realm: world, initial: DIVISOR });
	const { ratio, calls } = countedRatio({ world, divisor: divisor.reader });
	ratio.get();

	// When: a transaction zeroes the divisor, meets the panic, and aborts
	let inside: unknown;
	transact({
		context: world.transactions(),
		run: () => {
			divisor.writer.set(0);
			inside = thrownBy(ratio);
			return Err("abort");
		},
	});
	const computedBefore = calls.count;
	const after = ratio.get();

	// Then: the panic was tentative, and the cached value is back without a recompute
	assert(inside instanceof Panic, "inside, the read should meet the panic");

	assertEquals(
		after,
		DIVIDEND / DIVISOR,
		"the rollback should restore the value",
	);

	assertEquals(
		calls.count,
		computedBefore,
		"the restored value needs no recompute",
	);
});

Deno.test("a panic first computed inside an aborted batch is computed and reported again", () => {
	// Given: a ratio over a zero divisor, never read
	const { world, reports } = countedWorld();
	const divisor = signal({ realm: world, initial: 0 });
	const { ratio, calls } = countedRatio({ world, divisor: divisor.reader });

	// When: its first read is inside a batch, whose rethrow aborts it, then it is read again
	let inside: unknown;
	try {
		batch({ realm: world, run: () => ratio.get() });
	} catch (thrown: unknown) {
		inside = thrown;
	}
	const after = thrownBy(ratio);

	// Then: the rollback put it back uncomputed, so the read computed and reported a new panic
	assert(
		inside instanceof Panic && after instanceof Panic,
		"both reads should panic",
	);

	assert(inside !== after, "the panic inside should not survive the rollback");

	assertEquals(calls.count, 2, "the read after should compute again");

	assertEquals(reports, [inside, after], "each panic should be reported once");
});

Deno.test("a rollback puts back a memo's cached panic, the very same one", () => {
	// Given: a ratio whose divisor is zero, panicked and cached, and an effect that catches it
	const { world, reports } = countedWorld();
	const divisor = signal({ realm: world, initial: 0 });
	const { ratio, calls } = countedRatio({ world, divisor: divisor.reader });
	const shown: string[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					try {
						shown.push(String(ratio.get()));
					} catch {
						shown.push("error");
					}
				},
			});
		},
	});
	const cached = thrownBy(ratio);

	// When: a transaction fixes the divisor, reads the value, and aborts
	let inside: unknown;
	transact({
		context: world.transactions(),
		run: () => {
			divisor.writer.set(DIVISOR);
			inside = ratio.get();
			return Err("abort");
		},
	});
	const computedBefore = calls.count;
	const after = thrownBy(ratio);

	// Then: the value was tentative, and the very same panic is back, with no effect run
	assertEquals(inside, DIVIDEND / DIVISOR, "inside, the read should recover");

	assert(after === cached, "the rollback should restore the very same panic");

	assertEquals(
		calls.count,
		computedBefore,
		"the restored panic needs no recompute",
	);

	assertEquals(shown, ["error"], "an aborted transaction should run no effect");

	assertEquals(reports, [cached], "the panic should be reported once");
});

Deno.test("a memo over a store field caches its panic as a signal's memo does", () => {
	/** The stock the shop starts with. */
	const STOCK = 3;

	// Given: a memo of the stock that throws when it goes negative, two effects, and a title
	const { world, reports } = countedWorld();
	const shop = store({
		realm: world,
		initial: { stock: STOCK, title: "shop" },
	});
	let computes = 0;
	const stock = memo({
		realm: world,
		compute: () => {
			computes++;
			const left = shop.reader.get().stock;
			if (left < 0) throw new RangeError("negative stock");
			return left;
		},
	});
	const { value: watchers } = root({
		realm: world,
		run: () => {
			return [
				effect({ realm: world, run: () => void stock.get() }),
				effect({ realm: world, run: () => void stock.get() }),
			];
		},
	});

	// When: the stock goes negative, then only the title changes
	shop.writer.update((draft) => {
		draft.stock = -1;
	});
	const computedAtNegative = computes;
	shop.writer.update((draft) => {
		draft.title = "closed";
	});

	// Then: one compute, one report, the same panic for both effects; the title changed nothing
	assertEquals(
		computedAtNegative,
		2,
		"the memo should compute once for the change",
	);

	assertEquals(reports.length, 1, "the panic should be reported once");

	assertEquals(
		watchers.map(panicOf),
		[reports[0], reports[0]],
		"both effects should end with the one panic",
	);

	assertEquals(
		computes,
		computedAtNegative,
		"another field should not recompute it",
	);

	assert(
		thrownBy(stock) === reports[0],
		"a later read should meet the same panic",
	);
});

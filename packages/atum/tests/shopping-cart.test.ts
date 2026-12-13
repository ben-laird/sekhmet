/**
 * A shopping cart: the items and a discount code are signals, the
 * subtotal, discount and total are memos, and a receipt line is an effect.
 * Adding an item and a code together is one `batch`, so the receipt is
 * printed once, with both. A memo that nothing reads computes nothing, and
 * a memo whose reader goes away stops listening but keeps its cache.
 *
 * Exercises `@sekhmet/atum`'s `realm`, `signal`, `memo`, `effect`, `root`
 * and `batch`.
 */

import {
	batch,
	effect,
	memo,
	type Realm,
	realm,
	root,
	type SignalPair,
	type SignalReader,
	signal,
} from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** One line of the cart. */
interface Item {
	readonly name: string;
	readonly cents: number;
}

/** The book every scenario starts the cart with. */
const BOOK: Item = { name: "book", cents: 2000 };

/** The pen added later. */
const PEN: Item = { name: "pen", cents: 500 };

/** The code that takes 10% off. */
const TEN_OFF = "TEN";

/** A cart's signals and memos, with a count of how often `total` computed. */
interface Cart {
	readonly items: SignalPair<readonly Item[]>;
	readonly code: SignalPair<string>;
	readonly total: SignalReader<number>;
	readonly totals: { computed: number };
}

/** Builds a cart over `world`, holding the book and no code. */
function cart(world: Realm): Cart {
	const items = signal<readonly Item[]>({ realm: world, initial: [BOOK] });
	const code = signal({ realm: world, initial: "" });
	const subtotal = memo({
		realm: world,
		compute: () => {
			return items.reader.get().reduce((sum, item) => sum + item.cents, 0);
		},
	});
	const discount = memo({
		realm: world,
		compute: () => (code.reader.get() === TEN_OFF ? subtotal.get() / 10 : 0),
	});
	const totals = { computed: 0 };
	const total = memo({
		realm: world,
		compute: () => {
			totals.computed++;
			return subtotal.get() - discount.get();
		},
	});
	return { items, code, total, totals };
}

Deno.test("one batch prints one receipt with both changes", () => {
	// Given: a cart and an effect printing its receipt line
	const world = realm({ panics: definePanicRuntime() });
	const { items, code, total } = cart(world);
	const receipts: string[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					receipts.push(`${items.reader.get().length} items: ${total.get()}`);
				},
			});
		},
	});

	// When: a pen and the code are added together
	batch({
		realm: world,
		run: () => {
			items.writer.update((list) => [...list, PEN]);
			code.writer.set(TEN_OFF);
		},
	});

	// Then: two receipts, the second with the pen and the discount
	assertEquals(
		receipts,
		["1 items: 2000", "2 items: 2250"],
		"the batch should print one receipt with both changes",
	);
});

Deno.test("a memo nothing reads computes nothing", () => {
	// Given: a cart whose total nobody reads
	const world = realm({ panics: definePanicRuntime() });
	const { items, totals } = cart(world);

	// When: items change
	items.writer.update((list) => [...list, PEN]);

	// Then: the total never computed
	assertEquals(totals.computed, 0, "an unread memo should compute nothing");
});

Deno.test("a memo whose reader goes away keeps its cache and revalidates", () => {
	// Given: a total read by an effect
	const world = realm({ panics: definePanicRuntime() });
	const { items, code, total, totals } = cart(world);
	const { lifetime } = root({
		realm: world,
		run: () => effect({ realm: world, run: () => void total.get() }),
	});

	// When: the effect goes away, a code that takes nothing off is set, and total read
	// (the detach itself, counted in nun observers, is in src/edges.test.ts)
	lifetime.end();
	code.writer.set("NOPE");
	const read = total.get();
	const afterCode = totals.computed;
	items.writer.update((list) => [...list, PEN]);
	const afterPen = total.get();

	// Then: the useless code was cut off at the discount; the pen recomputed once
	assertEquals(
		[read, afterPen],
		[BOOK.cents, BOOK.cents + PEN.cents],
		"the detached total should follow the cart",
	);

	assertEquals(
		[afterCode, totals.computed],
		[1, 2],
		"the total should recompute only for the pen",
	);
});

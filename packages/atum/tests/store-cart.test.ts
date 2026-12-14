/**
 * A shopping cart in one store: the cart's rows, a code and the user are
 * one tree of plain data, a row per effect reads its own quantity, and a
 * memo totals the cart. A store reruns only what read a field that
 * changed: bumping one row's quantity reruns that row and the total,
 * adding a key reruns what listed the keys, a push reruns what read the
 * length, and one update of three fields runs each effect once. A row's
 * view stays the same object across edits and a reorder, and when the
 * list is rebuilt from its draft (`filter`, a spread, `concat`).
 *
 * Exercises `@sekhmet/atum`'s `store`, `realm`, `memo`, `effect` and
 * `root`.
 */

import {
	effect,
	memo,
	type Realm,
	realm,
	root,
	type SignalReader,
	type StorePair,
	store,
} from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";

/** One row of the cart. */
interface Item {
	readonly id: string;
	readonly name: string;
	readonly qty: number;
	readonly cents: number;
}

/** The whole shop's state. */
interface Shop {
	readonly cart: {
		readonly items: readonly Item[];
		readonly code: string;
		readonly notes: { readonly [key: string]: string };
	};
	readonly user: { readonly name: string };
}

/** What one mug costs. */
const MUG_CENTS = 900;

/** The rows every scenario starts with. */
const ROWS: readonly Item[] = [
	{ id: "a", name: "book", qty: 1, cents: 2000 },
	{ id: "b", name: "pen", qty: 2, cents: 150 },
	{ id: "c", name: "mug", qty: 1, cents: MUG_CENTS },
];

/** The total of {@linkcode ROWS}: 2000 + 300 + 900. */
const START_TOTAL = 3200;

/** The shop's store, the realm, and the total. */
interface ShopWorld {
	readonly world: Realm;
	readonly shop: StorePair<Shop>;
	readonly total: SignalReader<number>;
}

/** A shop holding {@linkcode ROWS}, and a memo totaling its cart. */
function shopWorld(): ShopWorld {
	const world = realm({ panics: definePanicRuntime() });
	const shop = store<Shop>({
		realm: world,
		label: "shop",
		initial: {
			cart: { items: ROWS, code: "", notes: {} },
			user: { name: "Ada" },
		},
	});
	const total = memo({
		realm: world,
		compute: () => {
			return shop.reader
				.get()
				.cart.items.reduce((sum, item) => sum + item.qty * item.cents, 0);
			// {}
		},
	});
	return { world, shop, total };
}

/** Runs `read` in an effect under a new root, and counts its runs. */
function watch({
	world,
	read,
}: {
	readonly world: Realm;
	readonly read: () => unknown;
}): { runs: number } {
	const count = { runs: 0 };
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					read();
					count.runs++;
				},
			});
		},
	});
	return count;
}

Deno.test("bumping one row's quantity reruns that row and the total, and no other row", () => {
	// Given: an effect per row, reading its quantity, and one reading the total
	const { world, shop, total } = shopWorld();
	const rows = ROWS.map((_, index) => {
		return watch({
			world,
			read: () => shop.reader.get().cart.items[index]?.qty,
		});
	});
	const totals = watch({ world, read: () => total.get() });

	// When: the third row's quantity goes up by one
	shop.writer.update((draft) => {
		const mug = draft.cart.items[2];
		if (mug !== undefined) mug.qty += 1;
	});

	// Then: only the third row's effect and the total's ran again
	assertEquals(
		rows.map((row) => row.runs),
		[1, 1, 2],
		"only the bumped row's effect should rerun",
	);

	assertEquals(totals.runs, 2, "the total's effect should rerun once");

	assertEquals(
		total.get(),
		START_TOTAL + MUG_CENTS,
		"the total should count the extra mug",
	);
});

Deno.test("adding a key reruns what lists the keys, and not what reads another field", () => {
	/** The note added to the cart. */
	const GIFT = "wrap it";

	// Given: an effect listing the notes' keys, and one reading the code
	const { world, shop } = shopWorld();
	const listed: string[][] = [];
	watch({
		world,
		read: () => listed.push(Object.keys(shop.reader.get().cart.notes)),
	});
	const code = watch({ world, read: () => shop.reader.get().cart.code });

	// When: a note is added
	shop.writer.update((draft) => {
		draft.cart.notes.gift = GIFT;
	});

	// Then: the key list reran with the new key; the code's effect didn't
	assertEquals(
		listed,
		[[], ["gift"]],
		"the keys' reader should rerun with the new key",
	);

	assertEquals(code.runs, 1, "a reader of another field should not rerun");
});

Deno.test("a push reruns what reads the length", () => {
	/** The row pushed onto the cart. */
	const LAMP: Item = { id: "d", name: "lamp", qty: 1, cents: 4500 };

	// Given: an effect reading how many rows there are, and one reading row 1
	const { world, shop } = shopWorld();
	const lengths: number[] = [];
	watch({
		world,
		read: () => lengths.push(shop.reader.get().cart.items.length),
	});
	const first = watch({
		world,
		read: () => shop.reader.get().cart.items[0]?.name,
	});

	// When: a row is pushed
	shop.writer.update((draft) => {
		draft.cart.items.push(LAMP);
	});

	// Then: the length's reader reran; the first row's didn't
	assertEquals(
		lengths,
		[ROWS.length, ROWS.length + 1],
		"the length's reader should rerun",
	);

	assertEquals(first.runs, 1, "the first row's reader should not rerun");
});

Deno.test("one update of three fields runs each effect once", () => {
	/** The new code. */
	const CODE = "TEN";

	/** The new user name. */
	const NAME = "Grace";

	// Given: one effect reading three fields, and one per field
	const { world, shop } = shopWorld();
	const seen: string[] = [];
	watch({
		world,
		read: () => {
			const now = shop.reader.get();
			seen.push(`${now.cart.code}/${now.user.name}/${now.cart.items[0]?.qty}`);
		},
	});
	const each = [
		watch({ world, read: () => shop.reader.get().cart.code }),
		watch({ world, read: () => shop.reader.get().user.name }),
		watch({ world, read: () => shop.reader.get().cart.items[0]?.qty }),
	];

	// When: one update changes all three
	shop.writer.update((draft) => {
		draft.cart.code = CODE;
		draft.user.name = NAME;
		const book = draft.cart.items[0];
		if (book !== undefined) book.qty = 3;
	});

	// Then: each effect ran once more, the combined one seeing all three changes
	assertEquals(
		seen,
		["/Ada/1", "TEN/Grace/3"],
		"the combined effect should run once, seeing the whole update",
	);

	assertEquals(
		each.map((one) => one.runs),
		[2, 2, 2],
		"each field's effect should run once more",
	);
});

Deno.test("a row's view stays the same object across edits and a reorder", () => {
	// Given: the views of the first and third rows
	const { shop } = shopWorld();
	const items = shop.reader.get().cart.items;
	const book = items[0];
	const mug = items[2];

	// When: the book's quantity changes, then the book and the mug swap places
	shop.writer.update((draft) => {
		const first = draft.cart.items[0];
		if (first !== undefined) first.qty = 5;
	});
	shop.writer.update((draft) => {
		const rows = draft.cart.items;
		const [first, third] = [rows[0], rows[2]];
		if (first === undefined || third === undefined) return;
		rows[0] = third;
		rows[2] = first;
	});

	// Then: the same views, at their new places, with their own data
	const after = shop.reader.get().cart.items;

	assert(after === items, "the list's view should be the same object");

	assert(after[2] === book, "the book's view should follow it to index 2");

	assert(after[0] === mug, "the mug's view should follow it to index 0");

	assertEquals(book?.qty, 5, "the book's view should read its new quantity");

	assertEquals(
		shop.reader.peek().cart.items.map((item) => item.id),
		["c", "b", "a"],
		"the snapshot should hold the new order",
	);
});

Deno.test("writing a field and writing it back marks nothing", () => {
	// Given: an effect reading the user's name
	const { world, shop } = shopWorld();
	const names = watch({ world, read: () => shop.reader.get().user.name });

	// When: one update changes the name and changes it back
	shop.writer.update((draft) => {
		draft.user.name = "Grace";
		draft.user.name = "Ada";
	});

	// Then: the effect didn't rerun
	assertEquals(names.runs, 1, "a field written back should mark no reader");
});

Deno.test("a snapshot never changes, and shares what an update didn't touch", () => {
	// Given: the snapshot before an update
	const { shop } = shopWorld();
	const before = shop.reader.peek();

	// When: the user's name changes
	shop.writer.update((draft) => {
		draft.user.name = "Grace";
	});

	// Then: the old snapshot is intact and frozen, and the cart is shared
	const after = shop.reader.peek();

	assertEquals(before.user.name, "Ada", "the old snapshot should be intact");

	assert(Object.isFrozen(before.user), "a snapshot's nodes should be frozen");

	assert(
		after.cart === before.cart,
		"an untouched subtree should be shared between snapshots",
	);

	assertEquals(
		shop.reader.meta.node().label,
		"shop",
		"the reader's node should be the store's commit channel",
	);
});

/** The row a fourth mug is added as. */
const EXTRA: Item = { id: "d", name: "mug", qty: 1, cents: MUG_CENTS };

Deno.test("a list rebuilt from its draft keeps its views, and reruns only what changed", () => {
	// Given: the list's and rows' views, and effects on the book, the list and its length
	const { world, shop } = shopWorld();
	const items = shop.reader.get().cart.items;
	const [book, , mug] = items;
	const bookQty = watch({ world, read: () => book?.qty });
	const list = watch({ world, read: () => shop.reader.get().cart.items });
	const length = watch({
		world,
		read: () => shop.reader.get().cart.items.length,
	});

	// When: the pen is filtered out, then a row is added by spread and by concat
	shop.writer.update((draft) => {
		draft.cart.items = draft.cart.items.filter((item) => item.id !== "b");
	});
	const filtered = shop.reader.get().cart.items;
	const afterFilter = [bookQty.runs, list.runs, length.runs];
	shop.writer.update((draft) => {
		draft.cart.items = [...draft.cart.items, EXTRA];
	});
	shop.writer.update((draft) => {
		draft.cart.items = draft.cart.items.concat([EXTRA]);
	});

	// Then: the same views throughout; only the length's reader reran
	assert(filtered === items, "the filtered list should keep its view");

	assert(filtered[0] === book, "the book should keep its view");

	assert(filtered[1] === mug, "the mug should keep its view at its new index");

	assertEquals(
		afterFilter,
		[1, 1, 2],
		"the filter should rerun the length's reader only",
	);

	const after = shop.reader.get().cart.items;

	assert(
		after === items && after[0] === book && after[1] === mug,
		"a spread and a concat should keep the list's and rows' views",
	);

	assertEquals(
		shop.reader.peek().cart.items.map((item) => item.id),
		["a", "c", "d", "d"],
		"the snapshot should hold the rebuilt list",
	);

	assertEquals(
		[bookQty.runs, list.runs, length.runs],
		[1, 1, 4],
		"each rebuild should rerun the length's reader only",
	);
});

Deno.test("a list replaced by new rows alone is a new list", () => {
	// Given: the list's view, and an effect on the list
	const { world, shop } = shopWorld();
	const items = shop.reader.get().cart.items;
	const list = watch({ world, read: () => shop.reader.get().cart.items });

	// When: the list is replaced by an array holding no draft of it
	shop.writer.update((draft) => {
		draft.cart.items = [EXTRA];
	});

	// Then: a new list, with a new view, and its reader reran
	assert(
		shop.reader.get().cart.items !== items,
		"a list built from no draft of the old one should be new",
	);

	assertEquals(list.runs, 2, "the list's reader should rerun");
});

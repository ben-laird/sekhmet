/**
 * A store's read-only view: a Proxy over an empty shell that answers
 * every reflective question about its node consistently with the Proxy
 * invariants, hands out the same child view on every read, tracks each
 * key read inside a computation in a cell made on that first read, and
 * refuses every write with `atum/ReaderWrite`.
 */

import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { effect } from "../effect.ts";
import { realm, stateOf } from "../realm.ts";
import { root } from "../scope.ts";
import { storeKernel } from "./kernel.ts";
import type { StoreKernel } from "./record.ts";
import type { StorePair } from "./store.ts";

/** The data each test's store starts with. */
interface Shop {
	readonly cart: { readonly items: readonly { readonly qty: number }[] };
	readonly user: { readonly name: string };
}

/** The first value of each test's store. */
const SHOP: Shop = {
	cart: { items: [{ qty: 1 }, { qty: 2 }] },
	user: { name: "Ada" },
};

/** A store over {@linkcode SHOP} labeled `shop`, its kernel, and its realm. */
function shopStore(): {
	readonly pair: StorePair<Shop>;
	readonly kernel: StoreKernel;
	readonly run: (read: () => void) => void;
} {
	const world = realm({ panics: definePanicRuntime() });
	const { pair, kernel } = storeKernel<Shop>({
		state: stateOf(world),
		initial: SHOP,
		label: "shop",
	});
	const run = (read: () => void): void => {
		root({ realm: world, run: () => void effect({ realm: world, run: read }) });
	};
	return { pair, kernel, run };
}

/** The labels of every cell a record holds, keys cell included. */
function cellLabels({
	kernel,
	node,
}: {
	readonly kernel: StoreKernel;
	readonly node: object;
}): (string | undefined)[] {
	const record = kernel.records.get(node);
	if (record === undefined) return [];
	const labels = [...record.cells.values()].map((cell) => {
		return cell.marks.receiver.meta.node().label;
	});
	if (record.keys !== undefined) {
		labels.push(record.keys.marks.receiver.meta.node().label);
	}
	return labels;
}

/** Runs `write` against a view, expecting `atum/ReaderWrite`, and returns its facts. */
function refusedWrite(write: () => unknown): unknown {
	const panic = assertThrows(
		write,
		Panic,
		undefined,
		"a write through a view should panic",
	);
	const issue = readIssue(panic.cause);

	assertEquals(
		issue?.code(),
		"atum/ReaderWrite",
		"the panic should carry atum/ReaderWrite",
	);

	return issue?.value();
}

Deno.test("get: a view reads its node's values, and the same child view each time", () => {
	// Given: a store's view
	const { pair } = shopStore();
	const view = pair.reader.get();

	// When: it is read twice, and an array's length and a method are read
	const first = view.cart;
	const second = view.cart;

	// Then: the same child view, leaves as values, and the array's own length
	assert(first === second, "a child should be the same view each read");

	assert(pair.reader.get() === view, "get should return the same root view");

	assertEquals(view.user.name, "Ada", "a leaf should read as its value");

	assertEquals(view.cart.items.length, 2, "an array's length should read");

	assertEquals(
		view.cart.items.map((item) => item.qty),
		[1, 2],
		"a prototype method should run over the view",
	);

	assert(view.cart !== pair.reader.peek().cart, "a view is never its node");
});

Deno.test("has, ownKeys and getOwnPropertyDescriptor agree with the node and the shell", () => {
	// Given: an object's view and an array's view
	const { pair } = shopStore();
	const view = pair.reader.get();
	const items = view.cart.items;

	// When: each is asked about its keys and properties
	const keys = Object.keys(view);
	const itemKeys = Reflect.ownKeys(items);
	const length = Object.getOwnPropertyDescriptor(items, "length");
	const user = Object.getOwnPropertyDescriptor(view, "user");

	// Then: the answers match the node, and length stays non-configurable
	assertEquals(
		keys,
		["cart", "user"],
		"Object.keys should list the node's keys",
	);

	assertEquals(
		itemKeys,
		["0", "1", "length"],
		"an array's own keys should include length",
	);

	assertEquals(
		length,
		{ value: 2, writable: true, enumerable: false, configurable: false },
		"length should be reported as the shell has it",
	);

	assert(
		user?.value === pair.reader.peek().user,
		"a descriptor should hold the snapshot's node, not a view",
	);

	assert("user" in view && !("missing" in view), "in should answer per key");

	assert("map" in items, "a prototype key should be in the view");

	assert(Array.isArray(items), "an array's view should be an array");

	assertEquals(
		JSON.parse(JSON.stringify(view)),
		SHOP,
		"the view should serialize as the snapshot does",
	);

	assertEquals(
		{ ...view.user },
		{ name: "Ada" },
		"a spread should copy values",
	);
});

Deno.test("every write trap panics with atum/ReaderWrite and its path", () => {
	// Given: a store's view
	const { pair } = shopStore();
	const view = pair.reader.get();
	const user = view.user;

	// When: each kind of write is tried
	const facts = [
		refusedWrite(() => Reflect.set(user, "name", "Grace")),
		refusedWrite(() => Reflect.defineProperty(user, "name", { value: "G" })),
		refusedWrite(() => Reflect.deleteProperty(user, "name")),
		refusedWrite(() => Reflect.setPrototypeOf(user, null)),
		refusedWrite(() => Reflect.preventExtensions(user)),
	];

	// Then: each panicked, naming where it was aimed
	assertEquals(
		facts,
		[
			{ path: "$.user.name" },
			{ path: "$.user.name" },
			{ path: "$.user.name" },
			{ path: "$.user" },
			{ path: "$.user" },
		],
		"each refused write should name its path",
	);

	assertEquals(pair.reader.peek().user.name, "Ada", "nothing should change");
});

Deno.test("an untracked read makes no cell; a tracked one makes a labeled cell per key", () => {
	// Given: a store read outside any computation
	const { pair, kernel, run } = shopStore();
	const snapshot = pair.reader.peek();
	void pair.reader.get().cart.items[1]?.qty;

	// When: an effect reads a quantity, the list's length and the cart's keys
	const untracked = cellLabels({ kernel, node: snapshot.cart.items });
	run(() => {
		const cart = pair.reader.get().cart;
		void cart.items[1]?.qty;
		void cart.items.length;
		void Object.keys(cart);
		void cart.items.map((item) => item);
	});

	// Then: no cell before; after, cells labeled by the path first read
	assertEquals(untracked, [], "an untracked read should make no cell");

	assertEquals(
		cellLabels({ kernel, node: snapshot.cart.items }),
		["shop.cart.items[1]", "shop.cart.items.length", "shop.cart.items[0]"],
		"the list should have a cell per key read, and none for map",
	);

	assertEquals(
		cellLabels({ kernel, node: snapshot.cart }),
		["shop.cart.items", "shop.cart.{keys}"],
		"the cart should have its key's cell and its keys cell",
	);

	assertEquals(
		cellLabels({ kernel, node: snapshot.cart.items[1] ?? {} }),
		["shop.cart.items[1].qty"],
		"a row should have a cell for the field read",
	);
});

Deno.test("a key read while absent is tracked, so adding it reruns the reader", () => {
	// Given: an effect checking for a key the user doesn't have yet
	const world = realm({ panics: definePanicRuntime() });
	const { pair } = storeKernel<{ user: { name: string; email?: string } }>({
		state: stateOf(world),
		initial: { user: { name: "Ada" } },
		label: undefined,
	});
	const seen: boolean[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => void seen.push("email" in pair.reader.get().user),
			});
		},
	});

	// When: the key is added
	pair.writer.update((draft) => {
		draft.user.email = "ada@example.com";
	});

	// Then: the effect reran and saw it
	assertEquals(
		seen,
		[false, true],
		"adding a key read while absent should rerun",
	);
});

Deno.test("an object's key named like a prototype's is tracked, and adding it reruns the reader", () => {
	/** A key every object's prototype has. */
	const KEY: string = "constructor";

	/** The value the own constructor key is given. */
	const OWN = 5;

	// Given: effects reading an object's constructor, and asking for it with in
	const world = realm({ panics: definePanicRuntime() });
	const { pair } = storeKernel<{ [key: string]: unknown }>({
		state: stateOf(world),
		initial: { a: 1 },
		label: undefined,
	});
	const seen: unknown[] = [];
	const asked: boolean[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => void seen.push(typeof pair.reader.get()[KEY]),
			});
			effect({
				realm: world,
				run: () => {
					asked.push(Object.hasOwn(pair.reader.peek(), KEY));
					void (KEY in pair.reader.get());
				},
			});
		},
	});

	// When: an own constructor key is added
	pair.writer.update((draft) => {
		draft[KEY] = OWN;
	});

	// Then: both effects reran, the first seeing the own value
	assertEquals(
		seen,
		["function", "number"],
		"a read of a prototype-named key should rerun when the key is added",
	);

	assertEquals(
		asked,
		[false, true],
		"in on a prototype-named key should rerun when the key is added",
	);
});

/** A user who may have an email. */
interface User {
	name: string;
	email?: string;
}

/** A store over a user, with a helper that runs a counted effect. */
function userStore(): {
	readonly pair: StorePair<{ user: User }>;
	readonly counted: (read: (user: User) => unknown) => { runs: number };
} {
	const world = realm({ panics: definePanicRuntime() });
	const { pair } = storeKernel<{ user: User }>({
		state: stateOf(world),
		initial: { user: { name: "Ada" } },
		label: undefined,
	});
	const counted = (read: (user: User) => unknown): { runs: number } => {
		const counter = { runs: 0 };
		root({
			realm: world,
			run: () => {
				effect({
					realm: world,
					run: () => {
						counter.runs++;
						void read(pair.reader.get().user);
					},
				});
			},
		});
		return counter;
	};
	return { pair, counted };
}

Deno.test("in depends on the key's presence, not its value", () => {
	/** The email the user gets, then changes to. */
	const EMAILS = ["ada@example.com", "ada@example.org"] as const;

	// Given: an effect asking whether the user has an email
	const { pair, counted } = userStore();
	const asking = counted((user) => "email" in user);

	// When: the name changes, the email is added, changed, then removed
	pair.writer.update((draft) => {
		draft.user.name = "Grace";
	});
	const afterName = asking.runs;
	pair.writer.update((draft) => {
		draft.user.email = EMAILS[0];
	});
	const afterAdd = asking.runs;
	pair.writer.update((draft) => {
		draft.user.email = EMAILS[1];
	});
	const afterChange = asking.runs;
	pair.writer.update((draft) => {
		delete draft.user.email;
	});

	// Then: it reran when the key came and went, and not for a value
	assertEquals(
		[afterName, afterAdd, afterChange, asking.runs],
		[1, 2, 2, 3],
		"in should rerun only when the key's presence changes",
	);
});

Deno.test("listing keys depends on the keys only", () => {
	// Given: effects listing the user's keys four ways
	const { pair, counted } = userStore();
	const listings = [
		counted((user) => Object.keys(user)),
		counted((user) => {
			const keys: string[] = [];
			for (const key in user) keys.push(key);
			return keys;
		}),
		counted((user) => Reflect.ownKeys(user)),
		counted((user) => Object.getOwnPropertyDescriptors(user)),
	];

	// When: a value changes, then a key is added
	pair.writer.update((draft) => {
		draft.user.name = "Grace";
	});
	const afterValue = listings.map(({ runs }) => runs);
	pair.writer.update((draft) => {
		draft.user.email = "grace@example.com";
	});

	// Then: none reran for the value, and each did for the key
	assertEquals(
		afterValue,
		[1, 1, 1, 1],
		"listing keys should not rerun when a value changes",
	);

	assertEquals(
		listings.map(({ runs }) => runs),
		[2, 2, 2, 2],
		"listing keys should rerun when a key is added",
	);
});

Deno.test("a descriptor's value is untracked, and spread or entries track values", () => {
	// Given: an effect reading a descriptor's value, and two reading values
	const { pair, counted } = userStore();
	const described = counted((user) => {
		return Object.getOwnPropertyDescriptor(user, "name")?.value;
	});
	const spread = counted((user) => ({ ...user }));
	const entries = counted((user) => Object.entries(user));

	// When: the name changes
	pair.writer.update((draft) => {
		draft.user.name = "Grace";
	});

	// Then: the descriptor's reader didn't rerun; the spread and entries did
	assertEquals(described.runs, 1, "a descriptor's value should be untracked");

	assertEquals(
		[spread.runs, entries.runs],
		[2, 2],
		"spread and Object.entries should track each value",
	);
});

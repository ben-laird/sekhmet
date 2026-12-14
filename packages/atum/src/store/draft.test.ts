/**
 * An update's draft: a Proxy the recipe mutates as if it were the value.
 * It answers reflective questions consistently with the Proxy invariants,
 * runs the array methods, clones every value assigned in, keeps a draft
 * moved within its own container and copies one placed anywhere else,
 * refuses what isn't plain data, and dies when its recipe returns. A
 * refused or throwing update commits nothing.
 */

import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { memo } from "../memo.ts";
import { realm } from "../realm.ts";
import { type StorePair, store } from "./store.ts";

/** The data each test's store starts with. */
interface List {
	items: { id: string; qty: number }[];
	archive: { id: string; qty: number }[];
	meta: { [key: string]: unknown };
}

/** A store holding three rows, `a` to `c`, and an empty archive. */
function listStore(): StorePair<List> {
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	return store<List>({
		realm: realm({ panics }),
		initial: {
			items: [
				{ id: "a", qty: 1 },
				{ id: "b", qty: 2 },
				{ id: "c", qty: 3 },
			],
			archive: [],
			meta: {},
		},
	});
}

/** The ids of the rows in a store's snapshot. */
function ids(pair: StorePair<List>): string[] {
	return pair.reader.peek().items.map((item) => item.id);
}

/** Runs `run`, expecting a panic with `code`, and returns its issue's value. */
function panicOf({
	run,
	code,
}: {
	readonly run: () => unknown;
	readonly code: string;
}): unknown {
	const panic = assertThrows(run, Panic, undefined, `${code} should panic`);
	const issue = readIssue(panic.cause);

	assertEquals(issue?.code(), code, `the panic should carry ${code}`);

	return issue?.value();
}

Deno.test("the array methods run on a draft, and the result is frozen", () => {
	// Given: a store of three rows
	const pair = listStore();

	// When: rows are pushed, popped, spliced, unshifted, sorted and truncated
	pair.writer.update((draft) => {
		draft.items.push({ id: "d", qty: 4 });
		draft.items.pop();
		draft.items.splice(1, 1);
		draft.items.unshift({ id: "z", qty: 0 });
		draft.items.sort((left, right) => right.qty - left.qty);
		draft.items.reverse();
		draft.items.length = 2;
	});

	// Then: the snapshot holds the result, frozen
	assertEquals(ids(pair), ["z", "a"], "the methods should all apply");

	assert(
		Object.isFrozen(pair.reader.peek().items),
		"the new array should be frozen",
	);
});

Deno.test("a draft's reflective traps agree with what it holds", () => {
	// Given: a store
	const pair = listStore();
	const seen: unknown[] = [];

	// When: the recipe adds and deletes a key, then asks the draft about itself
	pair.writer.update((draft) => {
		draft.meta.note = "x";
		draft.meta.gone = 1;
		delete draft.meta.gone;
		seen.push(
			Object.keys(draft.meta),
			"note" in draft.meta,
			Object.getOwnPropertyDescriptor(draft.items, "length"),
			Array.isArray(draft.items),
			JSON.parse(JSON.stringify(draft.meta)),
			{ ...draft.items[0] },
		);
	});

	// Then: each answer is consistent with the draft's contents
	assertEquals(
		seen,
		[
			["note"],
			true,
			{ value: 3, writable: true, enumerable: false, configurable: false },
			true,
			{ note: "x" },
			{ id: "a", qty: 1 },
		],
		"the draft should answer as its contents say",
	);

	assertEquals(
		pair.reader.peek().meta,
		{ note: "x" },
		"the delete should land",
	);
});

Deno.test("a value assigned in is cloned, a view assigned in too", () => {
	// Given: an outside object, and a view of the first row
	const pair = listStore();
	const outside = { id: "o", qty: 9 };
	const firstView = pair.reader.get().items[0];

	// When: both are assigned into the draft, then the outside object changes
	pair.writer.update((draft) => {
		draft.items.push(outside);
		if (firstView !== undefined) draft.archive.push(firstView);
	});
	outside.qty = 100;

	// Then: the store holds copies, sharing nothing
	const now = pair.reader.peek();

	assertEquals(
		now.items[3]?.qty,
		9,
		"a later change outside should not leak in",
	);

	assertEquals(
		now.archive[0],
		{ id: "a", qty: 1 },
		"a view should copy its node",
	);

	assert(now.archive[0] !== now.items[0], "the copy should be a new node");
});

Deno.test("a draft moved within its list keeps its view; one copied keeps nothing", () => {
	// Given: the views of rows a and c
	const pair = listStore();
	const [a, , c] = pair.reader.get().items;

	// When: c moves to the front, a is pushed again, and b moves to the archive
	pair.writer.update((draft) => {
		const [first, second, third] = draft.items;
		if (first === undefined || second === undefined || third === undefined) {
			return;
		}
		draft.items.splice(0, 3, third, first, first);
		draft.archive.push(second);
	});

	// Then: c and the first a keep their views; the second a and b are new
	const items = pair.reader.get().items;

	assertEquals(ids(pair), ["c", "a", "a"], "the rows should be reordered");

	assert(items[0] === c, "a row moved within its list should keep its view");

	assert(items[1] === a, "a row's first placement should keep its view");

	assert(items[2] !== a, "a second placement should be a copy");

	assertEquals(
		pair.reader.peek().archive,
		[{ id: "b", qty: 2 }],
		"a row moved to another list should be copied there",
	);
});

Deno.test("what isn't plain data is refused, and the update commits nothing", () => {
	// Given: a store
	const pair = listStore();
	const before = pair.reader.peek();

	// When: each refused write is tried in its own update
	const facts = [
		panicOf({
			code: "atum/NotPlainData",
			run: () => {
				pair.writer.update((draft) => {
					draft.meta.at = new Map();
				});
			},
		}),
		panicOf({
			code: "atum/NotPlainData",
			run: () => {
				pair.writer.update((draft) => {
					Reflect.set(draft.items, "extra", 1);
				});
			},
		}),
		panicOf({
			code: "atum/NotPlainData",
			run: () => {
				pair.writer.update((draft) => {
					Reflect.set(draft.meta, Symbol("s"), 1);
				});
			},
		}),
		panicOf({
			code: "atum/NotPlainData",
			run: () => {
				pair.writer.update((draft) => {
					Object.defineProperty(draft.meta, "x", { get: () => 1 });
				});
			},
		}),
		panicOf({
			code: "atum/NotPlainData",
			run: () => {
				pair.writer.update((draft) => {
					Object.freeze(draft.meta);
				});
			},
		}),
		panicOf({
			code: "atum/NotPlainData",
			run: () => {
				pair.writer.update((draft) => {
					Object.setPrototypeOf(draft.meta, null);
				});
			},
		}),
		panicOf({
			code: "atum/NotPlainData",
			run: () => {
				pair.writer.update((draft) => {
					draft.items.length = 5;
				});
			},
		}),
		panicOf({
			code: "atum/NotPlainData",
			run: () => {
				pair.writer.update((draft) => {
					draft.meta.self = draft.meta;
				});
			},
		}),
	];

	// Then: each names where and what; the snapshot never changed
	assertEquals(
		facts,
		[
			{ path: "$.meta.at", found: "a Map" },
			{ path: "$.items.extra", found: "a non-index key on an array" },
			{ path: "$.meta[Symbol(s)]", found: "a symbol key" },
			{ path: "$.meta.x", found: "an accessor" },
			{ path: "$.meta", found: "a non-extensible draft" },
			{ path: "$.meta", found: "a prototype change" },
			{ path: "$.items[3]", found: "a hole in an array" },
			{ path: "$.meta", found: "a cycle" },
		],
		"each refusal should name its path and what it found",
	);

	assert(
		pair.reader.peek() === before,
		"a refused update should commit nothing",
	);
});

Deno.test("a draft used after its recipe returns panics with atum/DraftEscaped", () => {
	// Given: a recipe that keeps its draft and a child draft
	const pair = listStore();
	const kept: { draft?: List; row?: { qty: number } | undefined } = {};
	pair.writer.update((draft) => {
		kept.draft = draft;
		kept.row = draft.items[0];
	});

	// When: each is read and written afterwards
	const read = () => kept.draft?.items;
	const write = () => {
		if (kept.row !== undefined) kept.row.qty = 9;
	};

	// Then: both panic, and the store is unchanged
	panicOf({ run: read, code: "atum/DraftEscaped" });

	panicOf({ run: write, code: "atum/DraftEscaped" });

	assertEquals(pair.reader.peek().items[0]?.qty, 1, "nothing should change");
});

Deno.test("an update from its own recipe, or from a memo, panics; a throw commits nothing", () => {
	// Given: a store, and a memo that updates it
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const world = realm({ panics });
	const pair = store({ realm: world, initial: { n: 1 } });
	const sneaky = memo({
		realm: world,
		compute: () => {
			pair.writer.update((draft) => {
				draft.n = 2;
			});
		},
	});

	// When: an update nests, a memo updates, and a recipe throws after writing
	const nested = () => {
		pair.writer.update(() => {
			pair.writer.update((draft) => {
				draft.n = 3;
			});
		});
	};
	const thrown = () => {
		pair.writer.update((draft) => {
			draft.n = 4;
			throw new Error("changed my mind");
		});
	};

	// Then: each is refused or abandoned, and n is still 1
	panicOf({ run: nested, code: "atum/NestedUpdate" });

	panicOf({ run: () => sneaky.get(), code: "atum/WriteInMemo" });

	assertThrows(
		thrown,
		Error,
		"changed my mind",
		"the recipe's throw should pass",
	);

	assertEquals(pair.reader.peek().n, 1, "no refused update should commit");

	pair.writer.update((draft) => {
		draft.n = 5;
	});

	assertEquals(pair.reader.peek().n, 5, "the store should still take updates");
});

Deno.test("a list rebuilt from its draft is validated, and an archived row in it is copied", () => {
	// Given: the view of row a
	const pair = listStore();
	const [a] = pair.reader.get().items;

	// When: a rebuild holds an accessor, then one holds a row from the archive
	const refused = panicOf({
		run: () => {
			pair.writer.update((draft) => {
				draft.meta = { at: 1 };
				draft.items = [
					...draft.items,
					{
						id: "x",
						get qty(): number {
							return 1;
						},
					},
				];
			});
		},
		code: "atum/NotPlainData",
	});
	pair.writer.update((draft) => {
		draft.archive.push({ id: "z", qty: 0 });
	});
	pair.writer.update((draft) => {
		draft.items = [...draft.items, ...draft.archive];
	});

	// Then: the accessor was refused and nothing committed; a kept its view
	assertEquals(
		refused,
		{ path: "$.items[3].qty", found: "an accessor" },
		"a rebuilt list's entries should be validated",
	);

	assertEquals(
		pair.reader.peek().meta,
		{},
		"the refused update commits nothing",
	);

	assertEquals(ids(pair), ["a", "b", "c", "z"], "the rows should be rebuilt");

	assert(pair.reader.get().items[0] === a, "row a should keep its view");

	assertEquals(
		pair.reader.peek().archive,
		[{ id: "z", qty: 0 }],
		"the archive should keep its row",
	);
});

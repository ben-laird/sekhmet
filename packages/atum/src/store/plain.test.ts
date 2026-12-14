/**
 * What a store accepts: plain data, validated and cloned on entry into
 * frozen nodes that share nothing with the caller. Anything else panics
 * with `atum/NotPlainData`, naming where it sat and what it was.
 */

import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { childPath, cloneData, ROOT_PATH } from "./plain.ts";

/** Clones `value` at the root, expecting a refusal, and returns its facts. */
function refusal(value: unknown): unknown {
	const panic = assertThrows(
		() => cloneData({ value, path: ROOT_PATH }),
		Panic,
		undefined,
		"data that isn't plain should panic",
	);
	const issue = readIssue(panic.cause);

	assertEquals(
		issue?.code(),
		"atum/NotPlainData",
		"the panic should carry atum/NotPlainData",
	);

	return issue?.value();
}

/** A class whose instances aren't plain data. */
class Point {
	/** Its horizontal coordinate. */
	readonly x: number = 1;
}

Deno.test("plain data is cloned into frozen nodes that share nothing", () => {
	// Given: plain data, with a row shared in two places
	const row = { qty: 1 };
	const data = { rows: [row, row], tags: { a: "x" }, none: null };

	// When: it is cloned
	const clone = cloneData({ value: data, path: ROOT_PATH });

	// Then: an equal, frozen copy, with the shared row copied twice
	assertEquals(clone, data, "the clone should equal the data");

	assert(clone !== data, "the clone should be a new object");

	assert(Object.isFrozen(clone), "the clone's nodes should be frozen");

	assert(!Object.isFrozen(data), "the caller's data should be untouched");

	assert(
		typeof clone === "object" &&
			clone !== null &&
			"rows" in clone &&
			Array.isArray(clone.rows),
		"the clone should hold its rows",
	);

	assert(
		clone.rows[0] !== clone.rows[1],
		"a shared node should come out as two copies, a tree",
	);
});

Deno.test("a primitive passes through, and a null prototype is kept", () => {
	// Given: a primitive, and an object with no prototype holding a __proto__ key
	const bare = Object.create(null);
	Object.defineProperty(bare, "__proto__", {
		value: 1,
		enumerable: true,
		writable: true,
		configurable: true,
	});

	// When: each is cloned
	const number = cloneData({ value: 3, path: ROOT_PATH });
	const clone = cloneData({ value: bare, path: ROOT_PATH });

	// Then: the primitive is itself; the object keeps no prototype and its key
	assertEquals(number, 3, "a primitive should pass through");

	assertEquals(
		Object.getPrototypeOf(clone),
		null,
		"a null prototype should be kept",
	);

	assertEquals(
		Object.getOwnPropertyDescriptor(clone, "__proto__")?.value,
		1,
		"a __proto__ key should stay a key",
	);
});

Deno.test("each kind of data that isn't plain is refused with its path", () => {
	// Given: one value of each refused kind, and where it sits
	const sparse: number[] = [1];
	sparse[2] = 3;
	const looped: { self?: unknown } = {};
	looped.self = looped;
	const withAccessor = Object.defineProperty({}, "x", {
		get: () => 1,
		enumerable: true,
	});
	const hidden = Object.defineProperty({}, "x", {
		value: 1,
		enumerable: false,
	});
	const keyed = { [Symbol("s")]: 1 };
	const labeled = Object.assign([1], { extra: 2 });
	const cases: readonly (readonly [unknown, unknown])[] = [
		[{ m: new Map() }, { path: "$.m", found: "a Map" }],
		[{ s: new Set() }, { path: "$.s", found: "a Set" }],
		[{ d: new Date(0) }, { path: "$.d", found: "a Date" }],
		[{ p: new Point() }, { path: "$.p", found: "a class instance" }],
		[{ f: () => 1 }, { path: "$.f", found: "a function" }],
		[{ y: Symbol("y") }, { path: "$.y", found: "a symbol" }],
		[{ list: sparse }, { path: "$.list[1]", found: "a hole in an array" }],
		[looped, { path: "$.self", found: "a cycle" }],
		[withAccessor, { path: "$.x", found: "an accessor" }],
		[hidden, { path: "$.x", found: "a non-enumerable property" }],
		[keyed, { path: "$", found: "a symbol key" }],
		[labeled, { path: "$.extra", found: "a non-index key on an array" }],
	];

	// When: each is cloned
	const facts = cases.map(([value]) => refusal(value));

	// Then: each refusal names where it sat and what was found
	assertEquals(
		facts,
		cases.map(([, expected]) => expected),
		"each refusal should carry its path and what was found",
	);
});

Deno.test("a path names keys as a reader would write them", () => {
	// Given: a parent path
	const parent = "$.cart";

	// When: children of an object and an array are named
	const named = [
		childPath({ path: parent, key: "items", inArray: false }),
		childPath({ path: parent, key: "2", inArray: true }),
		childPath({ path: parent, key: "odd key", inArray: false }),
	];

	// Then: a dot, an index, and a quoted key
	assertEquals(
		named,
		["$.cart.items", "$.cart[2]", '$.cart["odd key"]'],
		"paths should read as accessors",
	);
});

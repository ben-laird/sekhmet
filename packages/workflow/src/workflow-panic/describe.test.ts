/**
 * How the helpers render values into a panic's message: `describeValue`
 * shows any value the way a debugger would, shallowly and within bounds,
 * and `displayText` turns a value into text, neither ever running user code
 * or throwing.
 */

import { assertEquals } from "@std/assert";
import { describeValue, displayText } from "@/src/workflow-panic/describe.ts";

Deno.test("describeValue renders primitives the way a debugger shows them", () => {
	// Given: one value of every primitive type
	const values: unknown[] = [
		"text",
		42,
		-0,
		Number.NaN,
		10n,
		true,
		undefined,
		null,
		Symbol("tag"),
	];

	// When: describing each
	const described = values.map(describeValue);

	// Then: strings are quoted, -0 and BigInts are kept apart
	assertEquals(
		described,
		[
			'"text"',
			"42",
			"-0",
			"NaN",
			"10n",
			"true",
			"undefined",
			"null",
			"Symbol(tag)",
		],
		"each primitive should render as a debugger shows it",
	);
});

Deno.test("describeValue renders objects, arrays and class instances shallowly", () => {
	// Given: a plain object, an array, a class instance and a function
	class Point {
		x = 1;
		y = 2;
	}
	function area(): number {
		return 0;
	}

	// When: describing each
	const described = [
		describeValue({ kind: "triangle", "two words": [1, "a"] }),
		describeValue([]),
		describeValue({}),
		describeValue(new Point()),
		describeValue(area),
		describeValue(() => 0),
	];

	// Then: each reads like an object literal, prefixed by its class
	assertEquals(
		described,
		[
			'{ kind: "triangle", "two words": [1, "a"] }',
			"[]",
			"{}",
			"Point { x: 1, y: 2 }",
			"[Function: area]",
			"[Function: (anonymous)]",
		],
		"each should read like an object literal, prefixed by its class or kind",
	);
});

Deno.test("describeValue stops at a depth and an entry limit", () => {
	/** How many entries the long array holds, two more than are shown. */
	const LENGTH = 12;

	// Given: a deeply nested object and a long array
	const deep = { a: { b: { c: { d: 1 } } }, list: [[[1]]] };
	const long = Array.from({ length: LENGTH }, (_, index) => index);

	// When: describing them
	const described = [describeValue(deep), describeValue(long)];

	// Then: deep levels are summarized and extra entries counted
	assertEquals(
		described,
		[
			"{ a: { b: [Object] }, list: [[Array]] }",
			"[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, … 2 more]",
		],
		"levels past the depth limit should be summarized, and entries past ten counted",
	);
});

Deno.test("describeValue never throws on hostile values", () => {
	// Given: a cycle, a throwing getter, a throwing toJSON, a revoked Proxy and
	// a Proxy whose every trap throws
	const cycle: { self?: unknown } = {};
	cycle.self = cycle;
	const getter = {
		get boom(): never {
			throw new Error("getter ran");
		},
	};
	const json = {
		toJSON(): never {
			throw new Error("toJSON ran");
		},
	};
	const revocable = Proxy.revocable({}, {});
	revocable.revoke();
	const trap = (): never => {
		throw new Error("trap ran");
	};
	const hostile = new Proxy(
		{},
		{ getPrototypeOf: trap, ownKeys: trap, getOwnPropertyDescriptor: trap },
	);

	// When: describing each
	const described = [
		describeValue(cycle),
		describeValue(getter),
		describeValue(json),
		describeValue(revocable.proxy),
		describeValue(hostile),
	];

	// Then: each renders without running user code or throwing
	assertEquals(
		described,
		[
			"{ self: [Circular] }",
			"{ boom: [Getter] }",
			"{ toJSON: [Function: toJSON] }",
			"[unrenderable value]",
			"[unrenderable value]",
		],
		"each hostile value should render without running user code or throwing",
	);
});

Deno.test("describeValue survives a property whose descriptor trap throws", () => {
	// Given: a Proxy that lists keys but throws when one is read
	const proxy = new Proxy(
		{ a: 1 },
		{
			getOwnPropertyDescriptor: (): never => {
				throw new Error("trap ran");
			},
		},
	);

	// When: describing it
	const described = describeValue(proxy);

	// Then: only that entry is unrenderable
	assertEquals(
		described,
		"{ a: [unrenderable value] }",
		"only the entry whose descriptor trap throws should be unrenderable",
	);
});

Deno.test("displayText keeps strings and stringifies the rest", () => {
	/** Where the displayed URL points. */
	const URL_TEXT = "https://example.com/issues/1";

	// Given: a string, a URL, a symbol and an object whose toString throws
	const throwing = {
		toString(): never {
			throw new Error("toString ran");
		},
	};

	// When: displaying each
	const displayed = [
		displayText("plain"),
		displayText(new URL(URL_TEXT)),
		displayText(Symbol("s")),
		displayText(throwing),
	];

	// Then: strings pass through, and a throwing toString falls back to a description
	assertEquals(
		displayed,
		["plain", URL_TEXT, "Symbol(s)", "{ toString: [Function: toString] }"],
		"strings should pass through, others stringify, and a throwing toString fall back to a description",
	);
});

Deno.test("describeValue renders maps, sets, errors and typed arrays", () => {
	// Given: one of each built-in collection, and errors
	const map = new Map<unknown, unknown>([
		["a", 1],
		[{ k: 1 }, [2]],
	]);
	const set = new Set([1, "two"]);

	// When: describing each
	const described = [
		describeValue(map),
		describeValue(set),
		describeValue(new Map()),
		describeValue(new TypeError("bad input")),
		describeValue(new Error("")),
		describeValue(new Uint8Array([1, 2, 3])),
		describeValue(new BigInt64Array([5n])),
		describeValue({ nested: new Set([1]) }),
	];

	// Then: each shows its kind, size and first entries
	assertEquals(
		described,
		[
			'Map(2) { "a" => 1, { k: 1 } => [2] }',
			'Set(2) { 1, "two" }',
			"Map(0) {}",
			"[TypeError: bad input]",
			"[Error]",
			"Uint8Array(3) [1, 2, 3]",
			"BigInt64Array(1) [5n]",
			"{ nested: Set(1) { 1 } }",
		],
		"each built-in should show its kind, size and first entries",
	);
});

Deno.test("describeValue and displayText cut long strings and keys", () => {
	/** The huge string's length, 5 MB. */
	const LENGTH = 5_000_000;

	/** The huge key's length. */
	const KEY_LENGTH = 1_000_000;

	/** How many characters of a string `describeValue` keeps. */
	const DESCRIBED = 200;

	/** How many characters of a string `displayText` keeps. */
	const DISPLAYED = 1000;

	// Given: a 5 MB string and an object with a 1M-character key
	const huge = "a".repeat(LENGTH);
	const keyed = { [huge.slice(0, KEY_LENGTH)]: 1 };

	// When: rendering them
	const described = describeValue(huge);
	const key = describeValue(keyed);
	const text = displayText(huge);

	// Then: each keeps a bounded prefix and counts the rest
	assertEquals(
		described,
		`"${"a".repeat(DESCRIBED)}"… ${LENGTH - DESCRIBED} more chars`,
		"describeValue should keep 200 characters of a string and count the rest",
	);

	assertEquals(
		key,
		`{ "${"a".repeat(DESCRIBED)}"… ${KEY_LENGTH - DESCRIBED} more chars: 1 }`,
		"describeValue should cut a long key as it cuts a string",
	);

	assertEquals(
		text,
		`${"a".repeat(DISPLAYED)}… ${LENGTH - DISPLAYED} more chars`,
		"displayText should keep 1000 characters and count the rest",
	);
});

Deno.test("describeValue stays fast and small on huge collections", () => {
	/** The typed array's length. */
	const BYTES = 10_000_000;

	/** The array's and the Map's size. */
	const ENTRIES = 100_000;

	/** How long describing all three may take, in milliseconds. */
	const BUDGET_MS = 250;

	// Given: a 10M-element typed array, and a 100k-element array and Map
	const bytes = new Uint8Array(BYTES);
	const list = new Array<number>(ENTRIES).fill(7);
	const map = new Map(list.map((n, index) => [index, n]));

	// When: describing them, timed
	const started = performance.now();
	const described = [bytes, list, map].map(describeValue);
	const elapsed = performance.now() - started;

	// Then: each shows at most ten entries and a count, well within a second
	assertEquals(
		described,
		[
			"Uint8Array(10000000) [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, … 9999990 more]",
			"[7, 7, 7, 7, 7, 7, 7, 7, 7, 7, … 99990 more]",
			"Map(100000) { 0 => 7, 1 => 7, 2 => 7, 3 => 7, 4 => 7, 5 => 7, 6 => 7, 7 => 7, 8 => 7, 9 => 7, … 99990 more }",
		],
		"each should show ten entries and count the rest",
	);

	assertEquals(
		elapsed < BUDGET_MS,
		true,
		`describing them should take under ${BUDGET_MS} ms, but took ${elapsed} ms`,
	);
});

Deno.test("describeValue examines at most a hundred keys of an object", () => {
	/** How many own keys the Proxy reports. */
	const KEYS = 300_000;

	/** How many keys `describeValue` examines at most. */
	const EXAMINED = 100;

	// Given: a Proxy reporting 300k own keys, none of them enumerable, so each
	// examined key costs a trap call
	const keys = Array.from({ length: KEYS }, (_, index) => `k${index}`);
	let examined = 0;
	const proxy = new Proxy(
		{},
		{
			ownKeys: () => keys,
			getOwnPropertyDescriptor: () => {
				examined++;
				return undefined;
			},
		},
	);

	// When: describing it
	const described = describeValue(proxy);

	// Then: a hundred keys were examined and the rest only counted
	assertEquals(
		[described, examined],
		[`{ … ${KEYS - EXAMINED} more }`, EXAMINED],
		"a hundred keys should be examined and the rest only counted",
	);
});

Deno.test("describeValue shows holes in arrays", () => {
	// Given: a sparse array
	const sparse = new Array<number>(3);
	sparse[0] = 1;
	sparse[2] = 3;

	// When: describing it
	const described = describeValue(sparse);

	// Then: the hole is marked
	assertEquals(
		described,
		"[1, <empty>, 3]",
		"the hole should be marked as empty",
	);
});

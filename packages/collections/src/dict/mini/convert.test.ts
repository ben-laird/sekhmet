import { Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { get, len } from "./access.ts";
import { fromEntries, fromMap, toMap } from "./convert.ts";
import { keyedBy } from "./core.ts";
import { insert } from "./mutation.ts";

Deno.test("fromMap() and toMap() copy", () => {
	// Given: a source map and a dict made from it
	const source = new Map([["a", 1]]);
	const copied = fromMap(source);

	// When: changing the source and an exported copy
	source.set("b", 2);
	const exported = toMap(copied);
	exported.set("c", 3);

	// Then: neither change reaches the dict
	assertEquals(toMap(copied), new Map([["a", 1]]));
	assertEquals(len(copied), 1);
});

Deno.test("fromEntries() keeps the first key and the last value", () => {
	// Given: pairs with a repeated key
	const pairs: [string, number][] = [
		["http", 80],
		["ssh", 22],
		["http", 8080],
	];

	// When: building a dict of them
	const ports = fromEntries(pairs);

	// Then: one entry per key, in first-insertion order, with the last value
	assertEquals(
		[...ports],
		[
			["http", 8080],
			["ssh", 22],
		],
	);
	assertEquals(get(ports, "http"), Some(8080));
});

Deno.test("toMap() of a keyed dict is keyed by the original keys", () => {
	// Given: a dict keyed case-insensitively
	const users = keyedBy<string, number>({
		key: (name) => name.toLowerCase(),
	});
	insert(users, { key: "Ada", value: 1 });
	insert(users, { key: "ADA", value: 2 });

	// When: exporting it
	const exported = toMap(users);

	// Then: the map holds the first key with the last value
	assertEquals(exported, new Map([["Ada", 2]]));
});

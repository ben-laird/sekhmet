import { None, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { get, has, len } from "./access.ts";
import { dict } from "./core.ts";
import { insert, remove } from "./mutation.ts";

Deno.test("insert() returns the value it replaced", () => {
	// Given: an empty dict
	const hits = dict<string, number>();

	// When: inserting a new key, then the same key again
	const first = insert(hits, { key: "/", value: 1 });
	const second = insert(hits, { key: "/", value: 2 });

	// Then: None for the new key, Some of the old value after
	assertEquals([first, second], [None(), Some(1)]);
	assertEquals(get(hits, "/"), Some(2));
	assertEquals(len(hits), 1);
});

Deno.test("remove() returns the value it took, once", () => {
	// Given: a dict of one
	const ports = dict<string, number>();
	insert(ports, { key: "http", value: 80 });

	// When: removing it twice
	const removed = [remove(ports, "http"), remove(ports, "http")];

	// Then: Some of the value, then None; the key is gone
	assertEquals(removed, [Some(80), None()]);
	assertEquals(has(ports, "http"), false);
});

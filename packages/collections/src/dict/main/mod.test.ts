import { Option } from "@sekhmet/enum/option";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Entry } from "@/src/entry/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { Dict, dict, fromEntries, fromMap, keyedBy } from "./mod.ts";

Deno.test("main constructors return main Dicts whose methods chain", () => {
	// Given: main dicts from every constructor
	const made = [
		dict<string, number>(),
		fromEntries([["a", 1]]),
		fromMap(new Map([["a", 1]])),
		keyedBy<string, number>({ key: (name) => name.toLowerCase() }),
	];

	// When: inserting into each and reading it back
	const read = made.map((d) => {
		d.insert({ key: "A", value: 2 });
		return d
			.get("A")
			.map((n) => n * 10)
			.unwrapOr(0);
		// {}
	});

	// Then: every one is a main Dict, and every method ran
	for (const d of made) assertInstanceOf(d, Dict);
	assertEquals(read, [20, 20, 20, 20]);
});

Deno.test("main methods return main Options and Entries", () => {
	// Given: a main dict of one
	const ports = fromEntries([["http", 80]]);

	// When: reading a value and an entry
	const read = ports.get("http");
	const http = ports.entry("http");

	// Then: both are main classes, so they chain on
	assertType<IsExact<typeof http, Entry<string, number>>>(true);
	assertInstanceOf(read, Option);
	assertInstanceOf(http, Entry);
	assertEquals(http.andModify((n) => n + 1).orInsert(0), 81);
});

Deno.test("a main Dict is a mini Dict, and shares its storage", () => {
	// Given: a mini dict and a main view of it
	const source = mini.dict<string, number>();
	const view = Dict.fromMini(source);

	// When: inserting through the view
	view.insert({ key: "a", value: 1 });

	// Then: the mini dict sees it, and mini functions accept the view
	assertEquals(mini.toMap(source), new Map([["a", 1]]));
	assertEquals(mini.len(view), 1);
});

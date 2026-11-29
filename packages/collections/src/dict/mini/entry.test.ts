import { union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Entry } from "@/src/entry/mini/core.ts";
import { fromEntries } from "./convert.ts";
import { keyedBy } from "./core.ts";
import { entry } from "./entry.ts";
import { insert } from "./mutation.ts";

Deno.test("entry() is Occupied for a present key, Vacant for a missing one", () => {
	// Given: a dict of one port
	const ports = fromEntries([["http", 80]]);

	// When: taking the entries of a present and a missing key
	const present = entry(ports, "http");
	const missing = entry(ports, "ftp");

	// Then: each is the variant the dict says, typed as an Entry
	assertEquals(
		[unionKinds(present), unionKinds(missing)],
		["Occupied", "Vacant"],
	);
	assertType<IsExact<typeof present, Entry<string, number>>>(true);
});

Deno.test("entry() compares keys by the dict's identity", () => {
	// Given: a dict keyed case-insensitively, holding "Ada"
	const users = keyedBy<string, number>({
		key: (name) => name.toLowerCase(),
	});
	insert(users, { key: "Ada", value: 1 });

	// When: taking the entry of an equal key
	const equal = entry(users, "ADA");

	// Then: it is Occupied, and points at this dict
	assertEquals(unionKinds(equal), "Occupied");
	assertStrictEquals(union(equal).dict, users);
	assertEquals(union(equal).key, "ADA");
});

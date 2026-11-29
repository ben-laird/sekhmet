import { None, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { fromEntries } from "@/src/dict/mini/convert.ts";
import { keyedBy } from "@/src/dict/mini/core.ts";
import { entry } from "@/src/dict/mini/entry.ts";
import { insert } from "@/src/dict/mini/mutation.ts";
import { key, value } from "./accessors.ts";

Deno.test("value() is Some for Occupied and None for Vacant", () => {
	// Given: the entries of a present and a missing key
	const ports = fromEntries([["http", 80]]);

	// When: reading their values
	const read = [value(entry(ports, "http")), value(entry(ports, "ftp"))];

	// Then: Some of the stored value, then None
	assertEquals(read, [Some(80), None()]);
});

Deno.test("key() is the stored key for Occupied, the given one for Vacant", () => {
	// Given: a dict keyed case-insensitively, holding "Ada"
	const users = keyedBy<string, number>({
		key: (name) => name.toLowerCase(),
	});
	insert(users, { key: "Ada", value: 1 });

	// When: reading the keys of an equal key's entry and a new key's
	const read = [key(entry(users, "ADA")), key(entry(users, "Bob"))];

	// Then: the stored key for the first, the given key for the second
	assertEquals(read, ["Ada", "Bob"]);
});

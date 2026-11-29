import { match, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { dict } from "@/src/dict/mini/core.ts";
import { Entry, Occupied, Vacant } from "./core.ts";

Deno.test("Occupied() and Vacant() build their variants over a slot", () => {
	// Given: a dict and a key
	const ports = dict<string, number>();
	const slot = { dict: ports, key: "http" };

	// When: building one entry of each variant
	const entries = [Occupied(slot), Vacant(slot)];

	// Then: each is an Entry of its kind, holding the same slot
	assertEquals(entries.map(unionKinds), ["Occupied", "Vacant"]);
	assertEquals(
		entries.map((entry) => entry instanceof Entry),
		[true, true],
	);
	for (const entry of entries) assertStrictEquals(union(entry), slot);
});

Deno.test("an entry is matched like any enum", () => {
	// Given: a Vacant entry
	const vacant = Vacant({ dict: dict<string, number>(), key: "ada" });

	// When: matching it
	const said = match(vacant)({
		Occupied: () => "seen",
		Vacant: ({ key }) => `new: ${key}`,
	});

	// Then: the Vacant arm runs with its slot
	assertEquals(said, "new: ada");
});

Deno.test("an entry is invariant in its key and value types", () => {
	// Given: an entry of a dict of strings to numbers
	const narrow = Vacant({ dict: dict<string, number>(), key: "a" });

	// When: assigning it to wider types
	// @ts-expect-error: a wider value type would let a string into the dict
	const widerValue: Entry<string, number | string> = narrow;
	// @ts-expect-error: a wider key type would let a number key into the dict
	const widerKey: Entry<string | number, number> = narrow;

	// Then: neither compiles; at run time they are the same entry
	assertStrictEquals(widerValue, widerKey);
});

import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { fromEntries } from "@/src/dict/mini/convert.ts";
import { entry } from "@/src/dict/mini/entry.ts";
import { remove } from "@/src/dict/mini/mutation.ts";
import {
	expectOccupied,
	expectVacant,
	unwrapOccupied,
	unwrapOccupiedOr,
	unwrapOccupiedOrElse,
	unwrapVacant,
	unwrapVacantOr,
	unwrapVacantOrElse,
} from "./unwrap.ts";

Deno.test("expect…() and unwrap…() return their variant's slot", () => {
	// Given: the entries of a present and a missing key
	const ports = fromEntries([["http", 80]]);
	const present = entry(ports, "http");
	const missing = entry(ports, "ftp");

	// When: unwrapping each as its own variant
	const read = [
		expectOccupied(present, "http is configured"),
		unwrapOccupied(present),
		expectVacant(missing, "ftp is new"),
		unwrapVacant(missing),
	];

	// Then: each returns its slot, the dict and the key
	assertEquals(
		read.map(({ key }) => key),
		["http", "http", "ftp", "ftp"],
	);
	for (const slot of read) assertStrictEquals(slot.dict, ports);
});

Deno.test("expect…() and unwrap…() panic on the other variant", () => {
	// Given: the entries of a present and a missing key
	const ports = fromEntries([["http", 80]]);
	const present = entry(ports, "http");
	const missing = entry(ports, "ftp");

	// When: unwrapping each as the other variant
	// Then: expect… panics with its message, unwrap… with the standard one
	assertThrows(
		() => expectOccupied(missing, "ftp is configured"),
		Error,
		"ftp is configured",
	);
	assertThrows(
		() => unwrapOccupied(missing),
		Error,
		"Entry unwrapOccupied failed!",
	);
	assertThrows(
		() => expectVacant(present, "http is new"),
		Error,
		"http is new",
	);
	assertThrows(
		() => unwrapVacant(present),
		Error,
		"Entry unwrapVacant failed!",
	);
});

Deno.test("unwrap…Or() falls back only on the other variant", () => {
	// Given: the entries of a present and a missing key, and a fallback slot
	const ports = fromEntries([["http", 80]]);
	const present = entry(ports, "http");
	const missing = entry(ports, "ftp");
	const fallback = { dict: ports, key: "fallback" };

	// When: unwrapping both as each variant with the fallback
	const read = [
		unwrapOccupiedOr(present, fallback),
		unwrapOccupiedOr(missing, fallback),
		unwrapVacantOr(missing, fallback),
		unwrapVacantOr(present, fallback),
	];

	// Then: the own slot wins, the fallback fills in for the other
	assertEquals(
		read.map(({ key }) => key),
		["http", "fallback", "ftp", "fallback"],
	);
});

Deno.test("unwrap…OrElse() computes the fallback from the other slot", () => {
	// Given: the entries of a present and a missing key
	const ports = fromEntries([["http", 80]]);
	const present = entry(ports, "http");
	const missing = entry(ports, "ftp");
	const renamed = ({ key }: { readonly key: string }) => {
		return { dict: ports, key: `${key}!` };
	};

	// When: unwrapping both as each variant with a computed fallback
	const read = [
		unwrapOccupiedOrElse(present, renamed),
		unwrapOccupiedOrElse(missing, renamed),
		unwrapVacantOrElse(missing, renamed),
		unwrapVacantOrElse(present, renamed),
	];

	// Then: the fallback ran from the other variant's slot
	assertEquals(
		read.map(({ key }) => key),
		["http", "ftp!", "ftp", "http!"],
	);
});

Deno.test("the unwraps read the variant, not the dict", () => {
	// Given: an Occupied entry whose key was removed behind it
	const ports = fromEntries([["http", 80]]);
	const stale = entry(ports, "http");
	remove(ports, "http");

	// When: unwrapping it as Occupied
	const slot = unwrapOccupied(stale);

	// Then: the slot comes back without the stale-entry panic
	assertEquals(slot.key, "http");
});

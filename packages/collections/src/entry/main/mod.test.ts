import { Option } from "@sekhmet/enum/option";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { dict } from "@/src/dict/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { Entry, Occupied, Vacant } from "./mod.ts";

Deno.test("main Entry methods chain, and switch the entry in place", () => {
	// Given: a main Vacant entry
	const counts = dict<string, number>();
	const word = counts.entry("to");

	// When: counting through chained methods, twice
	word.andModify((n) => n + 1).orInsert(1);
	const returned = word.andModify((n) => n + 1);

	// Then: the same entry came back, now Occupied with the count
	assertStrictEquals(returned, word);
	assertEquals(word.isOccupied(), true);
	assertEquals(word.value().unwrap(), 2);
	assertInstanceOf(word.value(), Option);
});

Deno.test("main Entries unwrap their slot through methods", () => {
	// Given: the main entries of a present and a missing key
	const ports = dict<string, number>();
	ports.insert({ key: "http", value: 80 });
	const present = ports.entry("http");
	const missing = ports.entry("ftp");

	// When: unwrapping each through methods
	const computed = present.unwrapVacantOrElse(({ key }) => {
		return { dict: ports, key: `${key}!` };
	});
	const read = [
		present.unwrapOccupied().key,
		missing.expectVacant("ftp is new").key,
		missing.unwrapOccupiedOr({ dict: ports, key: "?" }).key,
		computed.key,
	];

	// Then: each method ran, panicking on the wrong variant
	assertEquals(read, ["http", "ftp", "?", "http!"]);
	assertThrows(() => missing.unwrapOccupied(), Error, "unwrapOccupied failed!");
});

Deno.test("main constructors return main Entries, which are mini Entries", () => {
	// Given: a dict and a slot in it
	const ports = dict<string, number>();
	const slot = { dict: ports, key: "http" };

	// When: building entries with the main constructors
	const vacant = Vacant(slot);
	const occupied = Occupied(slot);

	// Then: both are main and mini Entries, and mini functions accept them
	for (const entry of [vacant, occupied]) {
		assertInstanceOf(entry, Entry);
		assertInstanceOf(entry, mini.Entry);
	}
	assertEquals(mini.isVacant(vacant), true);
	assertEquals(mini.orInsert(vacant, 80), 80);
	assertEquals(occupied.value().unwrap(), 80);
});

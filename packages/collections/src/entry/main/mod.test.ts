import { Option } from "@sekhmet/enum/option";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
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

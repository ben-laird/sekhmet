import { match } from "@sekhmet/enum/core/mini";
import { Option } from "@sekhmet/enum/option";
import { isInvariantPanic } from "@sekhmet/workflow/invariant/invariant";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Dict, dict } from "@/src/dict/main/mod.ts";
import * as miniDict from "@/src/dict/mini/mod.ts";
import * as mini from "../mini/mod.ts";
import { Entry, type EntrySlot, Occupied, Vacant } from "./mod.ts";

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

Deno.test("match arms on a main Entry receive a main Dict (#130)", () => {
	// Given: a main dict holding ada, and her entry
	const users = dict<string, number>();
	users.insert({ key: "ada", value: 36 });
	const ada = users.entry("ada");

	// When: matching it and reading the dict from the slot with main methods
	const read = match(ada)({
		Occupied: ({ dict: slotDict, key }) => {
			assertType<IsExact<typeof slotDict, Dict<string, number>>>(true);
			return slotDict.get(key).unwrapOr(0) + 1;
		},
		Vacant: () => 0,
	});

	// Then: the slot's dict is a main Dict, and the arm ran on it
	assertEquals(read, 37);
	assertInstanceOf(ada.unwrapOccupied().dict, Dict);
	assertType<
		IsExact<ReturnType<typeof ada.unwrapOccupied>, EntrySlot<string, number>>
	>(true);
});

Deno.test("a main slot's Dict shares state with the outer dict", () => {
	// Given: a main dict, and a Vacant entry of it
	const users = dict<string, number>();
	const bob = users.entry("bob");

	// When: inserting through the slot's dict, then reading the outer dict
	match(bob)({
		Occupied: () => {},
		Vacant: ({ dict: slotDict, key }) => {
			slotDict.insert({ key, value: 1 });
		},
	});

	// Then: the outer dict sees it, and the now-stale entry still panics
	assertEquals(users.get("bob").unwrapOr(0), 1);
	const thrown = assertThrows(() => bob.orInsert(2));
	assertEquals(isInvariantPanic(thrown), true);
});

Deno.test("…OrElse callbacks on a main Entry receive a main slot", () => {
	// Given: a main dict holding ada, and an entry of each variant
	const users = dict<string, number>();
	users.insert({ key: "ada", value: 36 });
	const ada = users.entry("ada");
	const bob = users.entry("bob");

	// When: each …OrElse fallback reads the other variant's dict with main methods
	const occupied = bob.unwrapOccupiedOrElse(({ dict: slotDict, key }) => {
		assertType<IsExact<typeof slotDict, Dict<string, number>>>(true);
		return { dict: slotDict, key: slotDict.has(key) ? key : "ada" };
	});
	const vacant = ada.unwrapVacantOrElse(({ dict: slotDict }) => {
		slotDict.insert({ key: "cy", value: 1 });
		return { dict: slotDict, key: "cy" };
	});

	// Then: the fallbacks ran on main dicts that share the outer dict's state
	assertEquals(occupied.key, "ada");
	assertEquals(vacant.key, "cy");
	assertEquals(users.get("cy").unwrapOr(0), 1);
	assertEquals(users.get(occupied.key).unwrapOr(0), 36);
});

Deno.test("fromMini converts a mini entry's slot to a main Dict", () => {
	// Given: an entry of a mini dict
	const source = miniDict.dict<string, number>();
	miniDict.insert(source, { key: "ada", value: 36 });
	const miniEntry = miniDict.entry(source, "ada");

	// When: viewing it as a main Entry
	const view = Entry.fromMini(miniEntry);

	// Then: its slot holds a main Dict over the same storage, and both views agree
	const slot = view.unwrapOccupied();
	assertInstanceOf(slot.dict, Dict);
	slot.dict.insert({ key: "ada", value: 37 });
	assertEquals(miniDict.get(source, "ada"), miniDict.get(slot.dict, "ada"));
	view.remove();
	assertEquals(mini.isVacant(miniEntry), true);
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

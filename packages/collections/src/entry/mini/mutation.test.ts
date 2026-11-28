import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { isInvariantPanic } from "@sekhmet/workflow/invariant/invariant";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { get, has } from "@/src/dict/mini/access.ts";
import { fromEntries } from "@/src/dict/mini/convert.ts";
import { dict } from "@/src/dict/mini/core.ts";
import { entry } from "@/src/dict/mini/entry.ts";
import * as dictMutation from "@/src/dict/mini/mutation.ts";
import { value } from "./accessors.ts";
import type { Entry } from "./core.ts";
import {
	andModify,
	insert,
	orInsert,
	orInsertWith,
	orInsertWithKey,
	remove,
} from "./mutation.ts";
import { isOccupied, isVacant } from "./predicates.ts";

/** A seeded PRNG (mulberry32), so a failing case can be replayed. */
function random(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** The model's view of a key: `Some` when present. */
function asOption(modelled: number | undefined): Option<number> {
	if (modelled === undefined) return None();
	return Some(modelled);
}

/** Asserts that `run` panics as `Panic (Invariant)`. */
function assertStale(run: () => unknown): void {
	const thrown = assertThrows(run);
	assertEquals(isInvariantPanic(thrown), true);
}

Deno.test("orInsert() inserts into a Vacant entry and switches it", () => {
	// Given: a Vacant entry
	const ports = dict<string, number>();
	const http = entry(ports, "http");

	// When: filling it, then filling it again
	const first = orInsert(http, 80);
	const second = orInsert(http, 8080);

	// Then: the first value wins, and the entry is now Occupied
	assertEquals([first, second], [80, 80]);
	assertEquals(isOccupied(http), true);
	assertEquals(get(ports, "http"), Some(80));
});

Deno.test("orInsertWith() builds the value only when Vacant", () => {
	// Given: a dict of one, and a counting builder
	const groups = fromEntries([["a", ["ada"]]]);
	let built = 0;
	const make = (): string[] => {
		built += 1;
		return [];
	};

	// When: filling a present key and a missing one
	orInsertWith(entry(groups, "a"), make).push("alan");
	orInsertWith(entry(groups, "b"), make).push("bob");

	// Then: the builder ran once, for the missing key
	assertEquals(built, 1);
	assertEquals(
		[...groups],
		[
			["a", ["ada", "alan"]],
			["b", ["bob"]],
		],
	);
});

Deno.test("orInsertWithKey() builds the value from the key", () => {
	// Given: an empty dict
	const lengths = dict<string, number>();

	// When: filling it from the key, twice
	const first = orInsertWithKey(entry(lengths, "ada"), (name) => name.length);
	const second = orInsertWithKey(entry(lengths, "ada"), () => 0);

	// Then: the key built the value, and the second fill found it
	assertEquals([first, second], [3, 3]);
});

Deno.test("andModify() changes only an Occupied entry, and returns it", () => {
	// Given: the entries of a present and a missing key
	const counts = fromEntries([["a", 1]]);
	const present = entry(counts, "a");
	const missing = entry(counts, "b");

	// When: modifying both
	const returned = andModify(present, (n) => n + 1);
	andModify(missing, (n) => n + 1);

	// Then: only the present value changed; the missing key stays missing
	assertStrictEquals(returned, present);
	assertEquals(get(counts, "a"), Some(2));
	assertEquals(has(counts, "b"), false);
});

Deno.test("andModify() then orInsert() counts words", () => {
	// Given: an empty dict of counts
	const counts = dict<string, number>();

	// When: counting a sentence's words
	for (const word of ["to", "be", "or", "not", "to", "be"]) {
		orInsert(
			andModify(entry(counts, word), (n) => n + 1),
			1,
		);
	}

	// Then: each word is counted
	assertEquals(
		[...counts],
		[
			["to", 2],
			["be", 2],
			["or", 1],
			["not", 1],
		],
	);
});

Deno.test("insert() and remove() switch the entry in place", () => {
	// Given: a Vacant entry
	const ports = dict<string, number>();
	const http = entry(ports, "http");

	// When: inserting twice, then removing twice
	const inserted = [insert(http, 80), insert(http, 8080)];
	const occupied = isOccupied(http);
	const removed = [remove(http), remove(http)];

	// Then: the entry switched each time, and returned what it replaced
	assertEquals(inserted, [None(), Some(80)]);
	assertEquals(occupied, true);
	assertEquals(removed, [Some(8080), None()]);
	assertEquals(isVacant(http), true);
	assertEquals(has(ports, "http"), false);
});

Deno.test("an entry left stale by a change elsewhere panics", async (t) => {
	await t.step("an Occupied entry whose key was removed", () => {
		// Given: an Occupied entry, then its key removed behind it
		const ports = fromEntries([["http", 80]]);
		const http = entry(ports, "http");
		dictMutation.remove(ports, "http");

		// When: using it
		// Then: every operation panics as an invariant violation
		assertStale(() => orInsert(http, 1));
		assertStale(() => andModify(http, (n) => n));
		assertStale(() => insert(http, 1));
		assertStale(() => remove(http));
		assertStale(() => value(http));
	});

	await t.step("a Vacant entry whose key was inserted", () => {
		// Given: a Vacant entry, then its key inserted behind it
		const ports = dict<string, number>();
		const http = entry(ports, "http");
		dictMutation.insert(ports, { key: "http", value: 80 });

		// When: using it
		// Then: every operation panics, and the dict keeps its value
		assertStale(() => orInsert(http, 1));
		assertStale(() => andModify(http, (n) => n));
		assertStale(() => insert(http, 1));
		assertStale(() => remove(http));
		assertStale(() => value(http));
		assertEquals(get(ports, "http"), Some(80));
	});
});

Deno.test("entries agree with a Map model over random operations (property)", () => {
	// Given: a dict, a Map model of it, and random operations through entries
	const next = random(110);
	const subject = dict<number, number>();
	const model = new Map<number, number>();
	for (let step = 0; step < 2000; step++) {
		const key = Math.floor(next() * 8);
		const amount = Math.floor(next() * 100);
		const current: Entry<number, number> = entry(subject, key);

		// When: applying one operation to both
		const operation = Math.floor(next() * 5);
		const modelled = model.get(key);
		if (operation === 0) {
			const got = orInsert(current, amount);
			if (modelled === undefined) model.set(key, amount);
			assertEquals(got, modelled ?? amount);
		} else if (operation === 1) {
			andModify(current, (n) => n + amount);
			if (modelled !== undefined) model.set(key, modelled + amount);
		} else if (operation === 2) {
			const replaced = insert(current, amount);
			model.set(key, amount);
			assertEquals(replaced, asOption(modelled));
		} else if (operation === 3) {
			const removed = remove(current);
			model.delete(key);
			assertEquals(removed, asOption(modelled));
		} else {
			assertEquals(value(current), asOption(modelled));
		}

		// Then: the dict holds what the model holds, and the entry agrees
		assertEquals(new Map(subject), model, `step ${step}`);
		assertEquals(isOccupied(current), model.has(key));
	}
});

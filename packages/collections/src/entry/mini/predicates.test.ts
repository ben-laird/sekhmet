import { union } from "@sekhmet/enum/core/mini";
import { assertEquals, unreachable } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { fromEntries } from "@/src/dict/mini/convert.ts";
import { entry } from "@/src/dict/mini/entry.ts";
import type { EntrySlot } from "./core.ts";
import {
	isOccupied,
	isOccupiedAnd,
	isVacant,
	isVacantAnd,
} from "./predicates.ts";

Deno.test("isOccupied() and isVacant() test the variant", () => {
	// Given: the entries of a present and a missing key
	const ports = fromEntries([["http", 80]]);
	const present = entry(ports, "http");
	const missing = entry(ports, "ftp");

	// When: testing each against both predicates
	const tested = [
		isOccupied(present),
		isOccupied(missing),
		isVacant(missing),
		isVacant(present),
	];

	// Then: each matches only its own variant
	assertEquals(tested, [true, false, true, false]);
});

Deno.test("the predicates narrow the variant", () => {
	// Given: an Occupied entry
	const ports = fromEntries([["http", 80]]);
	const present = entry(ports, "http");

	// When: narrowing it
	if (!isOccupied(present)) unreachable();

	// Then: its slot reads directly
	const slot = union(present);
	assertType<IsExact<typeof slot, EntrySlot<string, number>>>(true);
	assertEquals(slot.key, "http");
});

Deno.test("isOccupiedAnd() tests the value, isVacantAnd() the key", () => {
	// Given: the entries of a present and a missing key
	const ports = fromEntries([["http", 80]]);
	const present = entry(ports, "http");
	const missing = entry(ports, "ftp");

	// When: testing each with both …And predicates
	const tested = [
		isOccupiedAnd(present, (port) => port === 80),
		isOccupiedAnd(present, (port) => port === 443),
		isOccupiedAnd(missing, () => true),
		isVacantAnd(missing, (key) => key === "ftp"),
		isVacantAnd(missing, (key) => key === "http"),
		isVacantAnd(present, () => true),
	];

	// Then: each holds only on its variant with a passing value or key
	assertEquals(tested, [true, false, false, true, false, false]);
});

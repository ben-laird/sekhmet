/**
 * How the `Memo` constructors build a memo: one variant per state, each an
 * `Enum` holding what it was built with.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { Memo, Poisoned, Unset, Value } from "./core.ts";

Deno.test("each constructor builds its variant of Memo", () => {
	/** What a computation returned. */
	const VALUE = 42;

	/** What a computation threw. */
	const PAYLOAD = "mapping bug";

	// Given: one memo of each kind
	const memos = [Unset<number>(), Value(VALUE), Poisoned<number>(PAYLOAD)];

	// When: each is read as an enum

	// Then: each is a Memo, with its kind and what it holds
	for (const memo of memos) {
		assertInstanceOf(memo, Memo, "each constructor should build a Memo");

		assertInstanceOf(memo, Enum, "each memo should be an Enum");
	}

	assertEquals(
		memos.map(unionKinds),
		["Unset", "Value", "Poisoned"],
		"each constructor should build its own kind",
	);

	assertEquals(
		memos.map(union),
		[undefined, VALUE, PAYLOAD],
		"each memo should hold what it was built with",
	);
});

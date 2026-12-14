/**
 * A store's records: a node's record is made once, and a known node's
 * record is found without computing anything for it.
 */

import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";
import { realm, stateOf } from "../realm.ts";
import { storeKernel } from "./kernel.ts";
import { recordOf } from "./record.ts";

/** The path the first read of the row is made through. */
const ROW_PATH = "$.rows[0]";

Deno.test("a known node's record is found without computing its path", () => {
	// Given: a store, and a row node with no record yet
	const world = realm({ panics: definePanicRuntime() });
	const { pair, kernel } = storeKernel({
		state: stateOf(world),
		initial: { rows: [{ qty: 1 }] },
		label: undefined,
	});
	const row = pair.reader.peek().rows[0] ?? {};
	const asked = { count: 0 };
	const pathOf = (): string => {
		asked.count++;
		return ROW_PATH;
	};

	// When: its record is asked for twice
	const first = recordOf({ kernel, node: row, pathOf });
	const second = recordOf({ kernel, node: row, pathOf });

	// Then: one record, made with the path, which was computed once
	assert(first === second, "the second ask should find the first record");

	assertEquals(first.path, ROW_PATH, "the record should keep its path");

	assertEquals(asked.count, 1, "the path should be computed only to make it");
});

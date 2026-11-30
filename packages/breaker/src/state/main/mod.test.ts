/** The main BreakerState. */

import { union } from "@sekhmet/enum/core/mini";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { BreakerState, Closed, Open } from "./mod.ts";

Deno.test("main BreakerState is a mini one, and fromMini views a mini one", () => {
	// Given: a mini snapshot, its main view, and a main snapshot
	const miniState = mini.Open(1_000);
	const view = BreakerState.fromMini(miniState);
	const main = Open(1_000);

	// When: each is checked against both classes

	// Then: both are main and mini, and a main snapshot views as itself
	assertInstanceOf(view, BreakerState);

	assertInstanceOf(main, mini.BreakerState);

	assertEquals(view, main);

	assertStrictEquals(BreakerState.fromMini(main), main);
});

Deno.test("main BreakerState methods narrow the snapshot", () => {
	// Given: a main closed snapshot
	const state = Closed({ failures: 2, era: 6 });

	// When: it is tested with its methods

	// Then: they hold, and the narrowed count reads directly
	assert(state.isClosedAnd(({ failures }) => failures === 2));

	assert(!state.isOpen() && !state.isHalfOpen());
	if (state.isClosed()) assertEquals(union(state).era, 6);
});

/**
 * How the `BreakerState` predicates tell a snapshot's kind: each holds for
 * its own kind, narrows the snapshot to what it holds, and its `…And` form
 * tests that value too.
 */

import { union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { type BreakerState, Closed, HalfOpen, Open } from "./core.ts";
import {
	isClosed,
	isClosedAnd,
	isHalfOpen,
	isHalfOpenAnd,
	isOpen,
	isOpenAnd,
} from "./predicates.ts";

/**
 * One snapshot of each kind, in order: closed with two failures in the
 * first era, open since 1 000, and half open with one trial in flight.
 */
const states: BreakerState[] = [
	Closed({ failures: 2, era: 0 }),
	Open(1_000),
	HalfOpen(1),
];

Deno.test("each predicate holds for its own kind only", () => {
	// Given: one snapshot of each kind

	// When: each predicate tests every snapshot
	const table = [isClosed, isOpen, isHalfOpen].map((is) => {
		return states.map((state) => is(state));
	});

	// Then: each holds on the diagonal alone
	assertEquals(
		table,
		[
			[true, false, false],
			[false, true, false],
			[false, false, true],
		],
		"isClosed, isOpen and isHalfOpen should each hold for their own kind only",
	);
});

Deno.test("a predicate narrows the snapshot to what it holds", () => {
	/** A closed breaker's count: two failures in a row, in era 6. */
	const COUNT = { failures: 2, era: 6 };

	// Given: a closed snapshot, typed as any snapshot
	const state: BreakerState = Closed(COUNT);

	// When: it is narrowed
	assert(isClosed(state), "a Closed snapshot should be closed");

	// Then: its count reads directly
	assertEquals(
		union(state),
		COUNT,
		"the narrowed snapshot should read as its count",
	);
});

Deno.test("each …And predicate tests the value too", () => {
	// Given: one snapshot of each kind
	const [closed, open, halfOpen] = states;

	assert(
		closed !== undefined && open !== undefined && halfOpen !== undefined,
		"there should be a snapshot of each kind",
	);

	// When: each is tested with a predicate that holds, and one that doesn't

	// Then: only the right kind with a holding predicate passes
	assertEquals(
		[
			isClosedAnd(closed, ({ failures }) => failures === 2),
			isClosedAnd(closed, ({ era }) => era > 0),
			isOpenAnd(open, (since) => since === 1_000),
			isOpenAnd(halfOpen, () => true),
			isHalfOpenAnd(halfOpen, (trials) => trials > 0),
			isHalfOpenAnd(closed, () => true),
		],
		[true, false, true, false, true, false],
		"an …And predicate should hold only for its kind with a predicate that holds",
	);
});

Deno.test("an …And test on a narrowed snapshot keeps its false branch", () => {
	/** When the breaker opened, by its clock. */
	const SINCE = 1_000;

	/** A time after {@linkcode SINCE}, so the snapshot didn't open after it. */
	const LATER = 2_000;

	// Given: a snapshot already narrowed to Open
	const state: BreakerState = Open(SINCE);

	assert(isOpen(state), "an Open snapshot should be open");

	// When: a failing predicate is tested on it
	const late = isOpenAnd(state, (since) => since > LATER);

	// Then: it doesn't hold, and the false branch still holds the Open snapshot
	assertEquals(late, false, "a predicate that fails should not hold");
	if (!isOpenAnd(state, (since) => since > LATER)) {
		assertType<IsExact<typeof state, never>>(false);

		assertEquals(
			union(state),
			SINCE,
			"the false branch should still read the Open snapshot",
		);
	}
});

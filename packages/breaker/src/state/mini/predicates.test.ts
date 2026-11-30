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
	assertEquals(table, [
		[true, false, false],
		[false, true, false],
		[false, false, true],
	]);
});

Deno.test("a predicate narrows the snapshot to what it holds", () => {
	// Given: a closed snapshot, typed as any snapshot
	const state: BreakerState = Closed({ failures: 2, era: 6 });

	// When: it is narrowed
	assert(isClosed(state));

	// Then: its count reads directly
	assertEquals(union(state), { failures: 2, era: 6 });
});

Deno.test("each …And predicate tests the value too", () => {
	// Given: one snapshot of each kind
	const [closed, open, halfOpen] = states;

	assert(closed !== undefined && open !== undefined && halfOpen !== undefined);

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
	);
});

Deno.test("an …And test on a narrowed snapshot keeps its false branch", () => {
	// Given: a snapshot already narrowed to Open
	const state: BreakerState = Open(1_000);

	assert(isOpen(state));

	// When: a failing predicate is tested on it
	const late = isOpenAnd(state, (since) => since > 2_000);

	// Then: it doesn't hold, and the false branch still holds the Open snapshot
	assertEquals(late, false);
	if (!isOpenAnd(state, (since) => since > 2_000)) {
		assertType<IsExact<typeof state, never>>(false);

		assertEquals(union(state), 1_000);
	}
});

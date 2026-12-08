import { union } from "@sekhmet/enum/core/mini";
import {
	FailedClosed,
	FailedOpen,
	type FailureMode,
	isFailedClosed,
	isFailedClosedAnd,
	isFailedOpen,
	isFailedOpenAnd,
} from "@sekhmet/enum/failure-mode/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";

Deno.test("isFailedOpen and isFailedClosed narrow the variant and its type", () => {
	// Given: one failure mode of each kind
	/** The details the open policy carries. */
	const OPEN_DETAILS = "cache";

	/** The status the closed policy carries. */
	const STATUS = 503;

	const open: FailureMode<string, number> = FailedOpen(OPEN_DETAILS);
	const closed: FailureMode<string, number> = FailedClosed(STATUS);

	// When / Then: each guard holds for its own kind only
	assertEquals(
		[isFailedOpen(open), isFailedOpen(closed)],
		[true, false],
		"isFailedOpen should hold for FailedOpen only",
	);

	assertEquals(
		[isFailedClosed(closed), isFailedClosed(open)],
		[true, false],
		"isFailedClosed should hold for FailedClosed only",
	);

	// Then: narrowing gives the details and drops the other side
	if (isFailedOpen(open)) {
		assertType<
			IsExact<
				ReturnType<typeof union<[kind: "FailedOpen", details: string]>>,
				string
			>
		>(true);
		const other: FailureMode<string, boolean> = open;

		assertEquals(
			union(open),
			OPEN_DETAILS,
			"a narrowed FailedOpen should read its details",
		);
		void other;
	}
	if (isFailedClosed(closed)) {
		const status: number = union(closed);

		assertEquals(
			status,
			STATUS,
			"a narrowed FailedClosed should read its status",
		);
	}
});

Deno.test("the …And guards narrow by a type-guard predicate", () => {
	// Given: a failure mode with unknown details
	/** Text details, which the type guard accepts. */
	const DETAILS = "cache";

	const mode: FailureMode<unknown, unknown> = FailedOpen(DETAILS);

	// When: it is tested with a type guard
	const isText = (details: unknown): details is string => {
		return typeof details === "string";
	};

	// Then: the details narrow to the guarded type
	if (isFailedOpenAnd(mode, isText)) {
		assertEquals(
			union(mode).toUpperCase(),
			DETAILS.toUpperCase(),
			"details narrowed to text should be usable as a string",
		);
	}

	assert(
		!isFailedClosedAnd(mode, isText),
		"isFailedClosedAnd should be false for a FailedOpen",
	);
});

Deno.test("the …And guards keep the false branch of a narrowed value (#104)", async (t) => {
	// Given: one value of each kind, already narrowed
	/** The details the open policy carries. */
	const OPEN_DETAILS = "cache";

	/** The status the closed policy carries. */
	const STATUS = 503;

	const open = FailedOpen<string, number>(OPEN_DETAILS);
	const closed = FailedClosed<string, number>(STATUS);

	assert(isFailedOpen(open), "a FailedOpen should narrow as open");

	assert(isFailedClosed(closed), "a FailedClosed should narrow as closed");

	// When: their predicates fail
	await t.step("FailedOpen stays usable", () => {
		/** Details the predicate looks for, which the policy does not hold. */
		const OTHER_DETAILS = "live";

		if (!isFailedOpenAnd(open, (details) => details === OTHER_DETAILS)) {
			// Then: the value is still FailedOpen, not never
			const details: string = union(open);

			assertEquals(
				details,
				OPEN_DETAILS,
				"a FailedOpen whose predicate fails should still read its details",
			);
		}
	});

	await t.step("FailedClosed stays usable", () => {
		/** A status the predicate looks for, which the policy does not hold. */
		const OTHER_STATUS = 429;

		if (!isFailedClosedAnd(closed, (status) => status === OTHER_STATUS)) {
			// Then: the value is still FailedClosed, not never
			const status: number = union(closed);

			assertEquals(
				status,
				STATUS,
				"a FailedClosed whose predicate fails should still read its status",
			);
		}
	});
});

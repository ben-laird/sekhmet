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
	const open: FailureMode<string, number> = FailedOpen("cache");
	const closed: FailureMode<string, number> = FailedClosed(503);

	// When / Then: each guard holds for its own kind only
	assertEquals([isFailedOpen(open), isFailedOpen(closed)], [true, false]);

	assertEquals([isFailedClosed(closed), isFailedClosed(open)], [true, false]);

	// Then: narrowing gives the details and drops the other side
	if (isFailedOpen(open)) {
		assertType<
			IsExact<
				ReturnType<typeof union<[kind: "FailedOpen", details: string]>>,
				string
			>
		>(true);
		const other: FailureMode<string, boolean> = open;

		assertEquals(union(open), "cache");
		void other;
	}
	if (isFailedClosed(closed)) {
		const status: number = union(closed);

		assertEquals(status, 503);
	}
});

Deno.test("the …And guards narrow by a type-guard predicate", () => {
	// Given: a failure mode with unknown details
	const mode: FailureMode<unknown, unknown> = FailedOpen("cache");

	// When: it is tested with a type guard
	const isText = (details: unknown): details is string => {
		return typeof details === "string";
	};

	// Then: the details narrow to the guarded type
	if (isFailedOpenAnd(mode, isText)) {
		assertEquals(union(mode).toUpperCase(), "CACHE");
	}

	assert(!isFailedClosedAnd(mode, isText));
});

Deno.test("the …And guards keep the false branch of a narrowed value (#104)", async (t) => {
	// Given: one value of each kind, already narrowed
	const open = FailedOpen<string, number>("cache");
	const closed = FailedClosed<string, number>(503);

	assert(isFailedOpen(open));

	assert(isFailedClosed(closed));

	// When: their predicates fail
	await t.step("FailedOpen stays usable", () => {
		if (!isFailedOpenAnd(open, (details) => details === "live")) {
			// Then: the value is still FailedOpen, not never
			const details: string = union(open);

			assertEquals(details, "cache");
		}
	});

	await t.step("FailedClosed stays usable", () => {
		if (!isFailedClosedAnd(closed, (status) => status === 429)) {
			// Then: the value is still FailedClosed, not never
			const status: number = union(closed);

			assertEquals(status, 503);
		}
	});
});

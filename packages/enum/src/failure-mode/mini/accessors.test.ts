import { union, unionKinds } from "@sekhmet/enum/core/mini";
import { left, right } from "@sekhmet/enum/either/mini";
import {
	FailedClosed,
	FailedOpen,
	type FailureMode,
	failedClosed,
	failedOpen,
	toEither,
} from "@sekhmet/enum/failure-mode/mini";
import { None, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";

Deno.test("failedOpen and failedClosed read the details of their own variant", () => {
	// Given: one failure mode of each kind
	/** The details the open policy carries. */
	const OPEN_DETAILS = "stale cache";

	/** The status the closed policy carries. */
	const STATUS = 503;

	const openMode = FailedOpen<string, number>(OPEN_DETAILS);
	const closedMode = FailedClosed<string, number>(STATUS);

	// When: each is read both ways
	const read = [
		[failedOpen(openMode), failedClosed(openMode)],
		[failedOpen(closedMode), failedClosed(closedMode)],
	];

	// Then: only the variant's own accessor is Some
	assertEquals(
		read,
		[
			[Some(OPEN_DETAILS), None()],
			[None(), Some(STATUS)],
		],
		"each accessor should be Some only for its own variant",
	);
});

Deno.test("failedOpen and failedClosed agree with Either's left and right", () => {
	// Given: failure modes of both kinds
	const modes: FailureMode<string, number>[] = [
		FailedOpen("a"),
		FailedOpen(""),
		FailedClosed(0),
		FailedClosed(503),
	];

	// When / Then: reading a side matches reading it through toEither
	for (const mode of modes) {
		assertEquals(
			failedOpen(mode),
			left(toEither(mode)),
			`failedOpen should agree with the left of toEither for ${unionKinds(mode)}(${JSON.stringify(union(mode))})`,
		);

		assertEquals(
			failedClosed(mode),
			right(toEither(mode)),
			`failedClosed should agree with the right of toEither for ${unionKinds(mode)}(${JSON.stringify(union(mode))})`,
		);
	}
});

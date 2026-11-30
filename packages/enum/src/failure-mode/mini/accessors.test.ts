import { union, unionKinds } from "@sekhmet/enum/core/mini";
import { left, right } from "@sekhmet/enum/either/mini";
import {
	closed,
	FailedClosed,
	FailedOpen,
	type FailureMode,
	open,
	toEither,
} from "@sekhmet/enum/failure-mode/mini";
import { None, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";

Deno.test("open and closed read the details of their own variant", () => {
	// Given: one failure mode of each kind
	/** The details the open policy carries. */
	const OPEN_DETAILS = "stale cache";

	/** The status the closed policy carries. */
	const STATUS = 503;

	const failedOpen = FailedOpen<string, number>(OPEN_DETAILS);
	const failedClosed = FailedClosed<string, number>(STATUS);

	// When: each is read both ways
	const read = [
		[open(failedOpen), closed(failedOpen)],
		[open(failedClosed), closed(failedClosed)],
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

Deno.test("open and closed agree with Either's left and right", () => {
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
			open(mode),
			left(toEither(mode)),
			`open should agree with the left of toEither for ${unionKinds(mode)}(${JSON.stringify(union(mode))})`,
		);

		assertEquals(
			closed(mode),
			right(toEither(mode)),
			`closed should agree with the right of toEither for ${unionKinds(mode)}(${JSON.stringify(union(mode))})`,
		);
	}
});

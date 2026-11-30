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
	const failedOpen = FailedOpen<string, number>("stale cache");
	const failedClosed = FailedClosed<string, number>(503);

	// When: each is read both ways
	const read = [
		[open(failedOpen), closed(failedOpen)],
		[open(failedClosed), closed(failedClosed)],
	];

	// Then: only the variant's own accessor is Some
	assertEquals(read, [
		[Some("stale cache"), None()],
		[None(), Some(503)],
	]);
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
		assertEquals(open(mode), left(toEither(mode)));

		assertEquals(closed(mode), right(toEither(mode)));
	}
});

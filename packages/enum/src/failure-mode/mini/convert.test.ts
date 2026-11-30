import { Left, Right } from "@sekhmet/enum/either/mini";
import {
	FailedClosed,
	FailedOpen,
	type FailureMode,
	fromEither,
	toEither,
} from "@sekhmet/enum/failure-mode/mini";
import { assertEquals } from "@std/assert";

Deno.test("toEither puts FailedOpen on the left and FailedClosed on the right", () => {
	// Given: one failure mode of each kind
	const open = FailedOpen<string, number>("cache");
	const closed = FailedClosed<string, number>(503);

	// When: each is converted
	const converted = [toEither(open), toEither(closed)];

	// Then: the details keep their side
	assertEquals(converted, [Left("cache"), Right(503)]);
});

Deno.test("toEither and fromEither are inverse", () => {
	// Given: failure modes of both kinds, with several details
	const modes: FailureMode<string, string>[] = [];
	for (const details of ["a", "", "cache"]) {
		modes.push(FailedOpen(details), FailedClosed(details));
	}

	// When / Then: a round trip through Either changes nothing, both ways
	for (const mode of modes) {
		assertEquals(fromEither(toEither(mode)), mode);

		assertEquals(toEither(fromEither(toEither(mode))), toEither(mode));
	}
});

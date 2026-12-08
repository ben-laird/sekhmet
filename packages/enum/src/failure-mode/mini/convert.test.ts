import { union, unionKinds } from "@sekhmet/enum/core/mini";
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
	/** The details the open policy carries. */
	const OPEN_DETAILS = "cache";

	/** The status the closed policy carries. */
	const STATUS = 503;

	const open = FailedOpen<string, number>(OPEN_DETAILS);
	const closed = FailedClosed<string, number>(STATUS);

	// When: each is converted
	const converted = [toEither(open), toEither(closed)];

	// Then: the details keep their side
	assertEquals(
		converted,
		[Left(OPEN_DETAILS), Right(STATUS)],
		"open details should go left and closed details right",
	);
});

Deno.test("toEither and fromEither are inverse", () => {
	// Given: failure modes of both kinds, with several details
	const modes: FailureMode<string, string>[] = [];
	for (const details of ["a", "", "cache"]) {
		modes.push(FailedOpen(details), FailedClosed(details));
	}

	// When / Then: a round trip through Either changes nothing, both ways
	for (const mode of modes) {
		const label = `${unionKinds(mode)}(${JSON.stringify(union(mode))})`;

		assertEquals(
			fromEither(toEither(mode)),
			mode,
			`a round trip through Either should give back ${label}`,
		);

		assertEquals(
			toEither(fromEither(toEither(mode))),
			toEither(mode),
			`a round trip from Either should give back the Either of ${label}`,
		);
	}
});

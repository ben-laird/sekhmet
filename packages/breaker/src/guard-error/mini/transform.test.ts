/**
 * How the `GuardError` transforms map one kind's value: `mapFailed` maps a
 * call's own error and `mapBlocked` the details of blocking, each leaving
 * the other kind as it was.
 */

import { union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals } from "@std/assert";
import { Blocked, Failed, type GuardError } from "./core.ts";
import { mapBlocked, mapFailed } from "./transform.ts";

Deno.test("mapFailed maps a Failed error and leaves Blocked as it was", () => {
	/** The guarded call's own error. */
	const ERROR = "timeout";

	/** Why the breaker blocked the call. */
	const DETAILS = "open";

	// Given: a failed and a blocked guard error
	const failed: GuardError<string, string> = Failed(ERROR);
	const blocked: GuardError<string, string> = Blocked(DETAILS);

	// When: each has its error mapped to its length
	const mappedFailed = mapFailed(failed, (error) => error.length);
	const mappedBlocked = mapFailed(blocked, (error) => error.length);

	// Then: only the failed one's value changed; both keep their kinds
	assertEquals(
		[unionKinds(mappedFailed), union(mappedFailed)],
		["Failed", ERROR.length],
		"mapFailed should map a Failed error's own error",
	);

	assertEquals(
		[unionKinds(mappedBlocked), union(mappedBlocked)],
		["Blocked", DETAILS],
		"mapFailed should leave a Blocked error as it was",
	);
});

Deno.test("mapBlocked maps Blocked details and leaves Failed as it was", () => {
	/** The guarded call's own error. */
	const ERROR = "timeout";

	/** Why the breaker blocked the call. */
	const DETAILS = "open";

	// Given: a failed and a blocked guard error
	const failed: GuardError<string, string> = Failed(ERROR);
	const blocked: GuardError<string, string> = Blocked(DETAILS);

	// When: each has its details mapped
	const mappedFailed = mapBlocked(failed, (details) => `breaker ${details}`);
	const mappedBlocked = mapBlocked(blocked, (details) => `breaker ${details}`);

	// Then: only the blocked one's value changed; both keep their kinds
	assertEquals(
		[unionKinds(mappedFailed), union(mappedFailed)],
		["Failed", ERROR],
		"mapBlocked should leave a Failed error as it was",
	);

	assertEquals(
		[unionKinds(mappedBlocked), union(mappedBlocked)],
		["Blocked", `breaker ${DETAILS}`],
		"mapBlocked should map a Blocked error's details",
	);
});

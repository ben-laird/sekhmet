import { union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals } from "@std/assert";
import { Blocked, Failed, type GuardError } from "./core.ts";
import { mapBlocked, mapFailed } from "./transform.ts";

Deno.test("mapFailed maps a Failed error and leaves Blocked as it was", () => {
	// Given: a failed and a blocked guard error
	const failed: GuardError<string, string> = Failed("timeout");
	const blocked: GuardError<string, string> = Blocked("open");

	// When: each has its error mapped to its length
	const mappedFailed = mapFailed(failed, (error) => error.length);
	const mappedBlocked = mapFailed(blocked, (error) => error.length);

	// Then: only the failed one's value changed; both keep their kinds
	assertEquals([unionKinds(mappedFailed), union(mappedFailed)], ["Failed", 7]);

	assertEquals(
		[unionKinds(mappedBlocked), union(mappedBlocked)],
		["Blocked", "open"],
	);
});

Deno.test("mapBlocked maps Blocked details and leaves Failed as it was", () => {
	// Given: a failed and a blocked guard error
	const failed: GuardError<string, string> = Failed("timeout");
	const blocked: GuardError<string, string> = Blocked("open");

	// When: each has its details mapped
	const mappedFailed = mapBlocked(failed, (details) => `breaker ${details}`);
	const mappedBlocked = mapBlocked(blocked, (details) => `breaker ${details}`);

	// Then: only the blocked one's value changed; both keep their kinds
	assertEquals(
		[unionKinds(mappedFailed), union(mappedFailed)],
		["Failed", "timeout"],
	);

	assertEquals(
		[unionKinds(mappedBlocked), union(mappedBlocked)],
		["Blocked", "breaker open"],
	);
});

import { match, union, unionKinds } from "@sekhmet/enum/core/mini";
import {
	FailedClosed,
	FailedOpen,
	type FailureMode,
} from "@sekhmet/enum/failure-mode/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";

Deno.test("the constructors build each variant with its details", () => {
	// Given: details for each side
	const route = "/public";
	const status = 503;

	// When: each variant is built
	const open = FailedOpen(route);
	const closed = FailedClosed(status);

	// Then: each holds its kind and details, and defaults the other side to never
	assertEquals([unionKinds(open), union(open)], ["FailedOpen", "/public"]);

	assertEquals([unionKinds(closed), union(closed)], ["FailedClosed", 503]);
	assertType<IsExact<typeof open, FailureMode<string, never>>>(true);
	assertType<IsExact<typeof closed, FailureMode<never, number>>>(true);
});

Deno.test("match names the decision on each arm", () => {
	// Given: a policy that fails closed
	const mode: FailureMode<string, number> = FailedClosed(503);

	// When: it is matched
	const said = match(mode)({
		FailedOpen: (route) => `through: ${route}`,
		FailedClosed: (code) => `blocked: ${code}`,
	});

	// Then: the closed arm ran
	assertEquals(said, "blocked: 503");
});

Deno.test("a failure mode is covariant in both sides", () => {
	// Given: a narrow failure mode, and a wide one
	const narrow: FailureMode<"cache", 503> = FailedOpen("cache");
	const wide: FailureMode<string, number> = FailedClosed(429);

	// When / Then: widening is accepted
	const widened: FailureMode<string, number> = narrow;

	// Then: narrowing is rejected, in either side
	// @ts-expect-error a string's details are not "cache"
	const narrowed: FailureMode<"cache", number> = wide;
	// @ts-expect-error a number's details are not 503
	const narrowedClosed: FailureMode<string, 503> = wide;

	void [widened, narrowed, narrowedClosed];
});

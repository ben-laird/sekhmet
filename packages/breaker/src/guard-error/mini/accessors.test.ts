import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import { details, error } from "./accessors.ts";
import { Blocked, Failed } from "./core.ts";

Deno.test("error is Some for Failed only", () => {
	// Given: a Failed value and another
	const held = Failed<string, string>("timeout");
	const other = Blocked<string, string>("open");

	// When: each is read for its error
	const some = error(held);
	const none = error(other);

	// Then: only the Failed value has it
	assertEquals(unwrap(some), "timeout");

	assert(isNone(none));
});

Deno.test("details is Some for Blocked only", () => {
	// Given: a Blocked value and another
	const held = Blocked<string, string>("open");
	const other = Failed<string, string>("timeout");

	// When: each is read for its details
	const some = details(held);
	const none = details(other);

	// Then: only the Blocked value has it
	assertEquals(unwrap(some), "open");

	assert(isNone(none));
});
